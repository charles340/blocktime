import { z } from '@hono/zod-openapi';

/** ICAO location indicator, e.g. LDZA. Input is trimmed and upper-cased. */
export const IcaoCode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{4}$/, 'Expected a four-character ICAO code')
  .openapi({ example: 'LDZA' });

/**
 * Where a flight starts or ends. Many US airfields have no ICAO code and are
 * logged under their three- or four-character FAA identifier, such as S50.
 */
export const LocationCode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(
    /^[A-Z0-9]{3,4}$/,
    'Expected an ICAO code or FAA identifier of 3 or 4 characters',
  )
  .openapi({ example: 'LDZA' });
