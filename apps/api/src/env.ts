import { z } from 'zod';

const schema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  // Directory for the PGlite data files, relative to apps/api.
  PGLITE_DIR: z.string().min(1).default('.pglite'),
});

export const env = schema.parse(process.env);
