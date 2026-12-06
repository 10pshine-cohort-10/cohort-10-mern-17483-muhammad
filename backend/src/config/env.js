import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.string().regex(/^\d{1,5}$/).transform(Number)
    .pipe(z.number().int().min(1).max(65535)).prefault('3000'),
  APP_ORIGIN: z.string().refine((value) => {
    const url = URL.parse(value);
    return url !== null && ['http:', 'https:'].includes(url.protocol) && url.origin === value;
  }).default('http://localhost:5173'),
});

export function readEnv(env = process.env) {
  const result = schema.safeParse(env);
  if (!result.success) {
    const fields = result.error.issues.map(({ path }) => path.join('.'));
    throw new Error(`Invalid environment variables (${fields.join(', ')})`);
  }
  return result.data;
}
