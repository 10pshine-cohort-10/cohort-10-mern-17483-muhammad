import { useEffect } from 'react';
import { io } from 'socket.io-client';

export default function useRealtime(refresh) {
  useEffect(() => {
    const socket = io({ transports: ['websocket'], autoConnect: false });
    const disconnected = (reason) => {
      if (reason === 'io server disconnect') refresh();
    };
    socket.on('notes:ready', refresh);
    socket.on('notes:changed', refresh);
    socket.on('disconnect', disconnected);
    socket.connect();
    return () => {
      socket.off('notes:ready', refresh);
      socket.off('notes:changed', refresh);
      socket.off('disconnect', disconnected);
      socket.disconnect();
    };
  }, [refresh]);
}
