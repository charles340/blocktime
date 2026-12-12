import { z } from 'zod';

const schema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  // Connection string of a Postgres server. Hosting platforms set this; an
  // empty value counts as unset.
  DATABASE_URL: z
    .string()
    .optional()
    .transform((value) => value || undefined),
  // Directory for the PGlite data files, relative to apps/api. Used when
  // DATABASE_URL is not set.
  PGLITE_DIR: z.string().min(1).default('.pglite'),
});

export const env = schema.parse(process.env);
