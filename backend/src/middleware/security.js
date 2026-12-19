import helmet from 'helmet';

export function securityHeaders(production) {
  return helmet({
    contentSecurityPolicy: production ? {
      directives: {
        connectSrc: ["'self'"],
        frameAncestors: ["'none'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
      },
    } : false,
    strictTransportSecurity: production ? { maxAge: 15_552_000, includeSubDomains: false } : false,
    referrerPolicy: { policy: 'no-referrer' },
    xFrameOptions: { action: 'deny' },
  });
}
