import { createRoute, z } from '@hono/zod-openapi';
import type { AirportService } from '../airports';
import { createRouter, ErrorSchema, json } from '../http';
import { LocationCode } from '../locations';
import { blockMinutes, MAX_BLOCK_MINUTES } from '../logbook/block-time';
import { RULESETS } from '../logbook/currency';
import { isNightLanding, nightMinutes } from '../logbook/night';
import { UpstreamError } from '../weather/upstream';

const NightQuery = z
  .object({
    departure: LocationCode,
    arrival: LocationCode,
    offBlock: z.iso
      .datetime({ offset: true })
      .openapi({ example: '2026-12-01T15:30:00Z' }),
    onBlock: z.iso
      .datetime({ offset: true })
      .openapi({ example: '2026-12-01T16:40:00Z' }),
    rules: z.enum(RULESETS).default('easa').openapi({
      description:
        'Decides what counts as a night landing: any landing at night for easa, one at least an hour after sunset and before sunrise for faa',
    }),
  })
  .superRefine((query, ctx) => {
    const total = blockMinutes(
      new Date(query.offBlock),
      new Date(query.onBlock),
    );
    if (total <= 0 || total > MAX_BLOCK_MINUTES) {
      ctx.addIssue({
        code: 'custom',
        path: ['onBlock'],
        message: 'Expected an on-block time up to 24 hours after off-block',
      });
    }
  });

const NightSchema = z
  .object({
    nightMinutes: z.number().int(),
    landingAtNight: z.boolean().openapi({
      description: 'Whether a landing at on-block time counts as at night',
    }),
  })
  .openapi('Night');

const night = createRoute({
  method: 'get',
  path: '/night',
  tags: ['flights'],
  description:
    'Night time for a flight, worked out from the sun along the great circle between the airports. Night is from the end of evening civil twilight to the start of morning civil twilight.',
  request: { query: NightQuery },
  responses: {
    200: json(NightSchema, 'Night time and the landing'),
    400: json(ErrorSchema, 'A field failed validation'),
    404: json(ErrorSchema, 'The position of an airport is not known'),
    429: json(ErrorSchema, 'Too many lookups by this pilot in the last minute'),
    502: json(ErrorSchema, 'The airport data source failed'),
  },
});

export function nightRoutes(airports: AirportService) {
  return createRouter().openapi(night, async (c) => {
    const query = c.req.valid('query');

    let from, to;
    try {
      [from, to] = await Promise.all([
        airports.find(query.departure),
        airports.find(query.arrival),
      ]);
    } catch (err) {
      if (!(err instanceof UpstreamError)) throw err;
      console.error('airport lookup failed:', err.message);
      return c.json({ error: err.message }, 502);
    }

    const unknown = !from ? query.departure : !to ? query.arrival : null;
    if (!from || !to) {
      return c.json({ error: `The position of ${unknown} is not known` }, 404);
    }

    const offBlock = new Date(query.offBlock);
    const onBlock = new Date(query.onBlock);
    return c.json(
      {
        nightMinutes: nightMinutes({ from, to, offBlock, onBlock }),
        landingAtNight: isNightLanding(query.rules, onBlock, to),
      },
      200,
    );
  });
}
