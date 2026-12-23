import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import * as auth from '../api/auth.js';
import { sessionChanged, sessionExpired, setCsrfToken } from '../api/client.js';

const AuthContext = createContext(null);
const startingSession = { status: 'loading', user: null, message: '' };

export function AuthProvider({ children }) {
  const [session, setSession] = useState(startingSession);
  const profileRequest = useRef(null);
  const channel = useRef(null);

  const updateSession = useCallback((data, message = '') => {
    setCsrfToken(data?.csrfToken);
    setSession({ status: 'ready', user: data?.user ?? null, message });
  }, []);

  const retry = useCallback(() => {
    profileRequest.current?.abort();
    const controller = new AbortController();
    profileRequest.current = controller;
    setCsrfToken(undefined);
    setSession(startingSession);
    auth.getProfile(controller.signal).then((profile) => {
      if (!controller.signal.aborted) updateSession(profile);
    }).catch((error) => {
      if (controller.signal.aborted) return;
      if (error.code === 'AUTHENTICATION_REQUIRED') {
        updateSession(null);
      } else {
        setSession({ status: 'error', user: null, message: error.message });
      }
    });
  }, [updateSession]);

  useEffect(() => {
    function expire() {
      profileRequest.current?.abort();
      updateSession(null, 'Your session ended. Sign in again to continue.');
    }
    retry();
    if (typeof BroadcastChannel === 'function') {
      channel.current = new BroadcastChannel('notes-session');
      channel.current.addEventListener('message', retry);
    }
    window.addEventListener(sessionChanged, retry);
    window.addEventListener(sessionExpired, expire);
    return () => {
      profileRequest.current?.abort();
      channel.current?.close();
      channel.current = null;
      setCsrfToken(undefined);
      window.removeEventListener(sessionChanged, retry);
      window.removeEventListener(sessionExpired, expire);
    };
  }, [retry, updateSession]);

  async function signIn(credentials) {
    const profile = await auth.login(credentials);
    profileRequest.current?.abort();
    updateSession(profile);
    channel.current?.postMessage('changed');
  }

  async function signOut() {
    await auth.logout();
    profileRequest.current?.abort();
    updateSession(null);
    channel.current?.postMessage('changed');
  }

  return (
    <AuthContext.Provider value={{ ...session, signIn, signOut, retry }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
