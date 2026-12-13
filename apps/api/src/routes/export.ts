import { createRoute, z } from '@hono/zod-openapi';
import { asc, eq } from 'drizzle-orm';
import type { Database } from '../db/client';
import { aircraft, flights } from '../db/schema';
import { createRouter, ErrorSchema, json } from '../http';
import { toCsv } from '../logbook/csv';
import { RULESETS } from '../logbook/currency';
import { formatDuration } from '../logbook/duration';
import { flightColumns, flightFilter, ListQuery } from './flights';

const ExportQuery = ListQuery.extend({
  rules: z.enum(RULESETS).default('easa').openapi({
    description:
      'Times are written as h:mm for easa and as decimal hours for faa',
  }),
});

const HEADER = [
  'Date',
  'Registration',
  'Type',
  'Class',
  'From',
  'Off block (UTC)',
  'To',
  'On block (UTC)',
  'Total',
  'Function',
  'PIC',
  'Night',
  'IFR',
  'Instrument',
  'Cross-country',
  'Day landings',
  'Night landings',
  'Approaches',
  'Holds',
  'Remarks',
];

const exportCsv = createRoute({
  method: 'get',
  path: '/export/flights.csv',
  tags: ['flights'],
  request: { query: ExportQuery },
  responses: {
    200: {
      content: { 'text/csv': { schema: z.string() } },
      description: 'The flights as a CSV file, oldest first',
    },
    400: json(ErrorSchema, 'A filter failed validation'),
  },
});

/** 2026-05-01 and 08:00 from a timestamp, both in UTC. */
function utcParts(instant: Date) {
  const iso = instant.toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}

export function exportRoutes(db: Database, now: () => Date) {
  return createRouter().openapi(exportCsv, async (c) => {
    const { rules, ...filters } = c.req.valid('query');
    const rows = await db
      .select(flightColumns)
      .from(flights)
      .innerJoin(aircraft, eq(flights.aircraftId, aircraft.id))
      .where(flightFilter(c.var.user.id, filters))
      .orderBy(asc(flights.offBlock), asc(flights.id));

    const time = (minutes: number) => formatDuration(minutes, rules);
    const csv = toCsv([
      HEADER,
      ...rows.map((flight) => {
        const off = utcParts(flight.offBlock);
        const on = utcParts(flight.onBlock);
        return [
          off.date,
          flight.aircraft.registration,
          flight.aircraft.type,
          flight.aircraft.class.toUpperCase(),
          flight.departure,
          off.time,
          flight.arrival,
          on.time,
          time(flight.totalMinutes),
          flight.pilotFunction,
          flight.picName,
          time(flight.nightMinutes),
          time(flight.ifrMinutes),
          time(flight.instrumentMinutes),
          time(flight.crossCountryMinutes),
          flight.landingsDay,
          flight.landingsNight,
          flight.approaches,
          flight.holds,
          flight.remarks,
        ];
      }),
    ]);

    const filename = `logbook-${utcParts(now()).date}.csv`;
    return c.body(csv, 200, {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${filename}"`,
    });
  });
}
