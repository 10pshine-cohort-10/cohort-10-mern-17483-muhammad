import { isIP } from 'node:net';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.string().regex(/^\d{1,5}$/).transform(Number)
    .pipe(z.number().int().min(1).max(65535)).prefault('3000'),
  APP_ORIGIN: z.string().refine((value) => {
    const url = URL.parse(value);
    return url !== null && ['http:', 'https:'].includes(url.protocol) && url.origin === value;
  }).default('http://localhost:5173'),
  TRUST_PROXY: z.string().transform((value) => value.trim() ? value.split(',').map((ip) => ip.trim()) : [])
    .refine((addresses) => addresses.every((ip) => isIP(ip) !== 0)).optional(),
}).refine(({ NODE_ENV, APP_ORIGIN }) => NODE_ENV !== 'production' || APP_ORIGIN.startsWith('https://'), {
  path: ['APP_ORIGIN'],
});

const databaseSchema = z.object({
  MONGODB_URI: z.string().regex(/^mongodb(?:\+srv)?:\/\/[^\s<>]+$/),
  MONGODB_DB: z.string().regex(/^[a-zA-Z0-9_-]{1,63}$/).default('notes_app_dev'),
});

const authSchema = z.object({
  SESSION_TTL_MINUTES: z.string().regex(/^\d{1,5}$/).transform(Number)
    .pipe(z.number().int().min(1).max(10_080)).prefault('1440'),
});

function parseEnvironment(schema, env) {
  const result = schema.safeParse(env);
  if (!result.success) {
    const fields = result.error.issues.map(({ path }) => path.join('.'));
    throw new Error(`Invalid environment variables (${fields.join(', ')})`);
  }
  return result.data;
}

export function readEnv(env = process.env) {
  return parseEnvironment(schema, env);
}

export function readDatabaseEnv(env = process.env) {
  return parseEnvironment(databaseSchema, env);
}

export function readAuthEnv(env = process.env) {
  return parseEnvironment(authSchema, env);
}
