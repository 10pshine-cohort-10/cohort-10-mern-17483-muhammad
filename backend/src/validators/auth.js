import { z } from 'zod';
import { AppError } from '../utils/errors.js';

const email = z.string().trim().normalize().toLowerCase().max(254).pipe(z.email());
const registration = z.strictObject({
  email,
  password: z.string().min(15).max(128),
  displayName: z.string().trim().min(1).max(80).optional(),
});
const login = z.strictObject({
  email,
  password: z.string().min(1).max(128),
});

function validate(schema, message) {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) throw new AppError(400, 'INVALID_AUTH_INPUT', message);
    req.authInput = result.data;
    next();
  };
}

export const validateRegistration = validate(
  registration,
  'Provide a valid email, a password of 15 to 128 characters, and an optional display name up to 80 characters.',
);
export const validateLogin = validate(login, 'Provide a valid email and password.');
