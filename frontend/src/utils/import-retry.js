import { withBrowserLock } from './browser-lock.js';

export async function importStorageKey(userId, archive) {
  const input = new TextEncoder().encode(JSON.stringify(archive));
  const hash = await crypto.subtle.digest('SHA-256', input);
  const fingerprint = Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `notes:pending-import:${userId}:${fingerprint}`;
}

export function rememberImport(storageKey, fallback) {
  return withBrowserLock(storageKey, () => {
    try {
      const key = localStorage.getItem(storageKey) ?? fallback;
      localStorage.setItem(storageKey, key);
      return key;
    } catch {
      return fallback;
    }
  });
}

export function forgetImport(storageKey, key) {
  return withBrowserLock(storageKey, () => {
    try {
      if (localStorage.getItem(storageKey) === key) localStorage.removeItem(storageKey);
    } catch {
      // Storage can be unavailable. The in-memory retry still works until the dialog closes.
    }
  });
}
