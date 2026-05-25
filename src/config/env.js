import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  PORT: z.coerce.number().default(3000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  LOG_LEVEL: z.string().default('info'),
  DATABASE_URL: z.string().url(),
  TOKEN_ENCRYPTION_KEY: z.string().length(64, 'Must be 64 hex chars (32 bytes)'),
  BUFFER_GRAPHQL_URL: z.string().url().default('https://graphql.buffer.com/'),
  ADMIN_API_KEY: z.string().min(8),
});

export const env = schema.parse(process.env);
