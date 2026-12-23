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
        clearTimeout(reconnectTimer);
        refresh();
      } else if (!socket.active) {
        reconnect();
      }
    };
    socket.on('notes:ready', ready);
    socket.on('notes:changed', refresh);
    socket.on('disconnect', disconnected);
    socket.on('connect_error', connectionFailed);
    socket.connect();
    return () => {
      clearTimeout(reconnectTimer);
      socket.off('notes:ready', ready);
      socket.off('notes:changed', refresh);
      socket.off('disconnect', disconnected);
      socket.off('connect_error', connectionFailed);
      socket.disconnect();
    };
  }, [refresh]);
}
