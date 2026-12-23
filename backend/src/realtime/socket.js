import cookieParser from 'cookie-parser';
import { Server } from 'socket.io';
import { findActiveSession } from '../repositories/session.js';
import { hashSessionToken, sessionCookies } from '../utils/session.js';

const ownerRoom = (id) => 'owner:' + id;
const sessionRoom = (hash) => 'session:' + hash;

export function createRealtime(db, config, logger) {
  const cookies = sessionCookies(config.NODE_ENV === 'production');
  const io = new Server({
    transports: ['websocket'],
    serveClient: false,
    maxHttpBufferSize: 1024,
    allowRequest: (request, done) => done(null, request.headers.origin === config.APP_ORIGIN),
  });

  io.use(async (socket, next) => {
    try {
      const token = cookies.read(socket.request);
      if (!token) return next(new Error('Session required.'));
      const hash = hashSessionToken(token);
      const session = await findActiveSession(db, hash);
      if (!session) return next(new Error('Session required.'));
      socket.data.session = { hash, userId: String(session.userId), expiresAt: session.expiresAt };
      next();
    } catch {
      next(new Error('Session unavailable.'));
    }
  });

  io.on('connection', (socket) => {
    const { hash, userId, expiresAt } = socket.data.session;
    socket.join(sessionRoom(hash));
    const expiry = setTimeout(() => socket.disconnect(true), Math.max(0, expiresAt.getTime() - Date.now()));
    expiry.unref();
    socket.once('disconnect', () => {
      clearTimeout(expiry);
      logger.info({ event: 'realtime.disconnect', userId }, 'Notes connection closed');
    });
    logger.info({ event: 'realtime.connect', userId }, 'Notes connection opened');
    // Join the session room before rechecking so concurrent revocation can disconnect this socket.
    void findActiveSession(db, hash).then((active) => {
      if (!active) socket.disconnect(true);
      else if (socket.connected) {
        socket.join(ownerRoom(userId));
        socket.emit('notes:ready');
      }
    }).catch(() => socket.disconnect(true));
  });

  return {
    attach(server) {
      io.attach(server);
      io.engine.use(cookieParser());
    },
    notify(userId, change) {
      io.to(ownerRoom(userId)).emit('notes:changed', change);
    },
    disconnectSession(hash) {
      io.in(sessionRoom(hash)).disconnectSockets(true);
    },
    close() {
      io.disconnectSockets(true);
      io.engine.close();
    },
  };
}
