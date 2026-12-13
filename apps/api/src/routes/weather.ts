import { createRoute, z } from '@hono/zod-openapi';
import { createRouter, ErrorSchema, json, orNull } from '../http';
import { IcaoCode } from '../locations';
import { FLIGHT_CATEGORIES } from '../weather/category';
import type { WeatherService } from '../weather/service';
import { UpstreamError } from '../weather/upstream';

const FlightCategory = z.enum(FLIGHT_CATEGORIES).openapi('FlightCategory');

const conditions = {
  wind: z.object({
    directionDeg: z.number().nullable(),
    variable: z.boolean(),
    speedKt: z.number().nullable(),
    gustKt: z.number().nullable(),
  }),
  visibility: z
    .object({
      sm: z.number().openapi({ description: 'Statute miles' }),
      orMore: z.boolean(),
    })
    .nullable(),
  weather: z.string().nullable().openapi({ example: '-RA BR' }),
  clouds: z.array(
    z.object({
      cover: z.string().openapi({ example: 'BKN' }),
      baseFt: z.number().nullable(),
    }),
  ),
  ceilingFt: z.number().nullable(),
  flightCategory: orNull(FlightCategory),
};

const MetarSchema = z
  .object({
    raw: z.string(),
    observedAt: z.iso.datetime(),
    ...conditions,
    temperatureC: z.number().nullable(),
    dewpointC: z.number().nullable(),
    altimeterHpa: z.number().nullable(),
  })
  .openapi('Metar');

const TafSchema = z
  .object({
    raw: z.string(),
    issuedAt: z.iso.datetime(),
    validFrom: z.iso.datetime(),
    validTo: z.iso.datetime(),
    periods: z.array(
      z
        .object({
          from: z.iso.datetime(),
          to: z.iso.datetime(),
          change: z.enum(['FM', 'BECMG', 'TEMPO', 'PROB']).nullable(),
          probability: z.number().nullable(),
          ...conditions,
        })
        .openapi('TafPeriod'),
    ),
  })
  .openapi('Taf');

const WeatherReportSchema = z
  .object({
    station: z.object({
      icao: z.string(),
      name: z.string().nullable(),
      latitude: z.number().nullable(),
      longitude: z.number().nullable(),
      elevationM: z.number().nullable(),
    }),
    metar: orNull(MetarSchema),
    taf: orNull(TafSchema),
    fetchedAt: z.iso.datetime(),
  })
  .openapi('WeatherReport');

const weather = createRoute({
  method: 'get',
  path: '/weather/{icao}',
  tags: ['weather'],
  description:
    'Latest METAR and TAF for a station, from aviationweather.gov. Responses are cached for two minutes.',
  request: {
    params: z.object({
      icao: IcaoCode.openapi({
        param: { name: 'icao', in: 'path' },
        example: 'LDZA',
      }),
    }),
  },
  responses: {
    200: json(WeatherReportSchema, 'Current reports for the station'),
    400: json(ErrorSchema, 'Not a four-character ICAO code'),
    404: json(ErrorSchema, 'The source has no reports for this station'),
    429: json(ErrorSchema, 'Too many lookups by this pilot in the last minute'),
    502: json(ErrorSchema, 'The weather source failed'),
  },
});

export function weatherRoutes(service: WeatherService) {
  return createRouter().openapi(weather, async (c) => {
    const { icao } = c.req.valid('param');

    let report;
    try {
      report = await service.get(icao);
    } catch (err) {
      if (!(err instanceof UpstreamError)) throw err;
      console.error(`weather lookup for ${icao} failed:`, err.message);
      return c.json({ error: err.message }, 502);
    }

    if (!report) {
      return c.json({ error: `No weather reports for ${icao}` }, 404);
    }
    return c.json(report, 200);
  });
}
