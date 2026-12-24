let csrfToken;
let sessionGeneration = 0;
export const sessionExpired = 'notes:session-expired';
export const sessionChanged = 'notes:session-changed';

export function setCsrfToken(token) {
  if (token !== csrfToken) sessionGeneration += 1;
  csrfToken = token;
}

export function getCsrfToken() {
  return csrfToken;
}

function changedSessionError() {
  const error = new Error('Your session changed. Try again.');
  error.code = 'SESSION_CHANGED';
  return error;
}

export async function apiRequest(path, { method = 'GET', body, signal, authenticated = true, idempotencyKey } = {}) {
  const generation = sessionGeneration;
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (authenticated) {
    if (!csrfToken) throw changedSessionError();
    headers['X-CSRF-Token'] = csrfToken;
  }
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;

  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      body: JSON.stringify(body),
      credentials: 'same-origin',
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error('Could not reach the server. Try again.');
  }

  const payload = response.status === 204 ? null : await response.json().catch(() => null);
  if (authenticated && generation !== sessionGeneration) throw changedSessionError();
  if (response.status === 204) return undefined;
  if (!response.ok) {
    if (authenticated && response.status === 401 && payload?.error?.code === 'AUTHENTICATION_REQUIRED') {
      window.dispatchEvent(new Event(sessionExpired));
    }
    if (authenticated && response.status === 403 && payload?.error?.code === 'INVALID_CSRF_TOKEN') {
      window.dispatchEvent(new Event(sessionChanged));
    }
    const error = new Error(payload?.error?.message ?? 'The request failed. Try again.');
    error.status = response.status;
    error.code = payload?.error?.code;
    throw error;
  }
  if (!payload || !Object.hasOwn(payload, 'data')) {
    throw new Error('The server returned an unexpected response.');
  }
  return payload;
}
