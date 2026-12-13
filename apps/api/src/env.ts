import { z } from 'zod';

// An empty value in the environment counts as unset.
const optional = z
  .string()
  .optional()
  .transform((value) => value || undefined);

const schema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  // Connection string of a Postgres server. Hosting platforms set this.
  DATABASE_URL: optional,
  // Directory for the PGlite data files, relative to apps/api. Used when
  // DATABASE_URL is not set.
  PGLITE_DIR: z.string().min(1).default('.pglite'),

  // Directory with the built web app (apps/web/dist). When set, the API
  // serves it too, so one process is the whole site.
  WEB_DIST: optional,

  // Sign-in. See auth/config.ts for how these combine.
  AUTH_DISABLED: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  PUBLIC_URL: optional,
  GITHUB_CLIENT_ID: optional,
  GITHUB_CLIENT_SECRET: optional,
  GOOGLE_CLIENT_ID: optional,
  GOOGLE_CLIENT_SECRET: optional,
});

export const env = schema.parse(process.env);
