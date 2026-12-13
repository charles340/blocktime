import { createRoute, z } from '@hono/zod-openapi';
import type { AirportService } from '../airports';
import { createRouter, ErrorSchema, json } from '../http';
import { LocationCode } from '../locations';
import { solarDate, sunTimes } from '../logbook/night';
import { UpstreamError } from '../weather/upstream';

const SunQuery = z.object({
  station: LocationCode,
  date: z.iso.date().optional().openapi({
    description: 'The date at the station. Without it, today there.',
    example: '2026-12-21',
  }),
});

const time = (description: string) =>
  z.iso.datetime().nullable().openapi({ description });

const SunSchema = z
  .object({
    station: z.string(),
    date: z.iso.date(),
    civilDawn: time('Morning civil twilight begins, which ends the night'),
    sunrise: time('Sunrise'),
    sunset: time('Sunset'),
    civilDusk: time('Evening civil twilight ends, which starts the night'),
  })
  .openapi('SunTimes');

const sun = createRoute({
  method: 'get',
  path: '/sun',
  tags: ['weather'],
  description:
    'Civil twilight, sunrise and sunset at an airport, to the minute, in UTC. A time is null when the sun does not reach that height on the day, as near the poles.',
  request: { query: SunQuery },
  responses: {
    200: json(SunSchema, 'The times for the day'),
    400: json(ErrorSchema, 'A field failed validation'),
    404: json(ErrorSchema, 'The position of the airport is not known'),
    429: json(ErrorSchema, 'Too many lookups by this pilot in the last minute'),
    502: json(ErrorSchema, 'The airport data source failed'),
  },
});

export function sunRoutes(airports: AirportService, now: () => Date) {
  return createRouter().openapi(sun, async (c) => {
    const query = c.req.valid('query');

    let where;
    try {
      where = await airports.find(query.station);
    } catch (err) {
      if (!(err instanceof UpstreamError)) throw err;
      console.error('airport lookup failed:', err.message);
      return c.json({ error: err.message }, 502);
    }
    if (!where) {
      return c.json(
        { error: `The position of ${query.station} is not known` },
        404,
      );
    }

    const date = query.date ?? solarDate(now(), where);
    const times = sunTimes(date, where);
    const iso = (value: Date | null) => value?.toISOString() ?? null;
    return c.json(
      {
        station: query.station,
        date,
        civilDawn: iso(times.civilDawn),
        sunrise: iso(times.sunrise),
        sunset: iso(times.sunset),
        civilDusk: iso(times.civilDusk),
      },
      200,
    );
  });
}
