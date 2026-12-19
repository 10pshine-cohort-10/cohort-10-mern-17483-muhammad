import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import * as auth from '../api/auth.js';
import { sessionExpired, setCsrfToken } from '../api/client.js';

const AuthContext = createContext(null);
const startingSession = { status: 'loading', user: null, message: '' };

export function AuthProvider({ children }) {
  const [session, setSession] = useState(startingSession);
  const [attempt, setAttempt] = useState(0);

  const updateSession = useCallback((data, message = '') => {
    setCsrfToken(data?.csrfToken);
    setSession({ status: 'ready', user: data?.user ?? null, message });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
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
    return () => controller.abort();
  }, [attempt, updateSession]);

  useEffect(() => {
    function expire() {
      updateSession(null, 'Your session ended. Sign in again to continue.');
    }
    window.addEventListener(sessionExpired, expire);
    return () => window.removeEventListener(sessionExpired, expire);
  }, [updateSession]);

  async function signIn(credentials) {
    updateSession(await auth.login(credentials));
  }

  async function signOut() {
    await auth.logout();
    updateSession(null);
  }

  function retry() {
    setSession(startingSession);
    setAttempt((current) => current + 1);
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
