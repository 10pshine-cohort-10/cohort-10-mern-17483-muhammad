import { useEffect } from 'react';
import { io } from 'socket.io-client';
import { getCsrfToken } from '../api/client.js';

const maxAttempts = 5;

export default function useRealtime(refresh) {
  useEffect(() => {
    const socket = io({
      transports: ['websocket'],
      autoConnect: false,
      reconnectionAttempts: maxAttempts,
      auth: { csrfToken: getCsrfToken() },
    });
    let attempts = 0;
    let reconnectTimer;
    let authRejected = false;
    const reconnect = () => {
      if (attempts >= maxAttempts || reconnectTimer !== undefined) return;
      reconnectTimer = setTimeout(() => {
        reconnectTimer = undefined;
        socket.connect();
      }, 500 * 2 ** attempts);
      attempts += 1;
    };
    const ready = () => {
      attempts = 0;
      refresh();
    };
    const disconnected = (reason) => {
      if (reason !== 'io server disconnect') return;
      refresh();
      reconnect();
    };
    const connectionFailed = (error) => {
      if (['AUTHENTICATION_REQUIRED', 'INVALID_CSRF_TOKEN'].includes(error.data?.code)) {
        authRejected = true;
        clearTimeout(reconnectTimer);
        refresh();
      } else if (!socket.active) {
        reconnect();
      }
    };
    const resume = () => {
      if (socket.connected || authRejected) return;
      clearTimeout(reconnectTimer);
      reconnectTimer = undefined;
      attempts = 0;
      socket.connect();
    };
    socket.on('notes:ready', ready);
    socket.on('notes:changed', refresh);
    socket.on('disconnect', disconnected);
    socket.on('connect_error', connectionFailed);
    window.addEventListener('online', resume);
    window.addEventListener('focus', resume);
    socket.connect();
    return () => {
      clearTimeout(reconnectTimer);
      socket.off('notes:ready', ready);
      socket.off('notes:changed', refresh);
      socket.off('disconnect', disconnected);
      socket.off('connect_error', connectionFailed);
      window.removeEventListener('online', resume);
      window.removeEventListener('focus', resume);
      socket.disconnect();
    };
  }, [refresh]);
}
