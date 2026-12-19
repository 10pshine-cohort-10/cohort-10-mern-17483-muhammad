let csrfToken;
export const sessionExpired = 'notes:session-expired';

export function setCsrfToken(token) {
  csrfToken = token;
}

export async function apiRequest(path, { method = 'GET', body, signal, authenticated = true } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (authenticated && csrfToken && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    headers['X-CSRF-Token'] = csrfToken;
  }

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

  if (response.status === 204) return undefined;

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    if (authenticated && response.status === 401 && payload?.error?.code === 'AUTHENTICATION_REQUIRED') {
      window.dispatchEvent(new Event(sessionExpired));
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
