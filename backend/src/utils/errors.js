export class AppError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function authenticationRequired() {
  return new AppError(401, 'AUTHENTICATION_REQUIRED', 'Sign in to continue.');
}
