import helmet from 'helmet';

export function securityHeaders(productionOrigin) {
  return helmet({
    contentSecurityPolicy: productionOrigin ? {
      directives: {
        connectSrc: ["'self'", productionOrigin.replace(/^https:/, 'wss:')],
        frameAncestors: ["'none'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
      },
    } : false,
    strictTransportSecurity: productionOrigin ? { maxAge: 15_552_000, includeSubDomains: false } : false,
    referrerPolicy: { policy: 'no-referrer' },
    xFrameOptions: { action: 'deny' },
  });
}
