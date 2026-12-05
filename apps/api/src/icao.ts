import { z } from '@hono/zod-openapi';

/** ICAO location indicator, e.g. LDZA. Input is trimmed and upper-cased. */
export const IcaoCode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{4}$/, 'Expected a four-character ICAO code')
  .openapi({ example: 'LDZA' });
