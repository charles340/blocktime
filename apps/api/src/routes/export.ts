import { createRoute, z } from '@hono/zod-openapi';
import { asc, eq } from 'drizzle-orm';
import type { Database } from '../db/client';
import { aircraft, flights } from '../db/schema';
import { createRouter, ErrorSchema, json } from '../http';
import { CSV_COLUMNS, type CsvColumn } from '../logbook/columns';
import { toCsv } from '../logbook/csv';
import { RULESETS } from '../logbook/currency';
import { utcDate } from '../logbook/dates';
import { formatDuration } from '../logbook/duration';
import { flightColumns, flightFilter, ListQuery } from './flights';

const ExportQuery = ListQuery.extend({
  rules: z.enum(RULESETS).default('easa').openapi({
    description:
      'Times are written as h:mm for easa and as decimal hours for faa',
  }),
});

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

const COLUMN_KEYS = Object.keys(CSV_COLUMNS) as CsvColumn[];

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
    const lines = rows.map((flight): Record<CsvColumn, string | number> => {
      const off = utcParts(flight.offBlock);
      const on = utcParts(flight.onBlock);
      return {
        date: off.date,
        registration: flight.aircraft.registration,
        type: flight.aircraft.type,
        class: flight.aircraft.class.toUpperCase(),
        departure: flight.departure,
        offBlock: off.time,
        arrival: flight.arrival,
        onBlock: on.time,
        total: time(flight.totalMinutes),
        pilotFunction: flight.pilotFunction,
        picName: flight.picName,
        nightMinutes: time(flight.nightMinutes),
        ifrMinutes: time(flight.ifrMinutes),
        instrumentMinutes: time(flight.instrumentMinutes),
        crossCountryMinutes: time(flight.crossCountryMinutes),
        landingsDay: flight.landingsDay,
        landingsNight: flight.landingsNight,
        approaches: flight.approaches,
        holds: flight.holds,
        remarks: flight.remarks,
      };
    });
    // Object.values keeps the order the keys were written in, which is the
    // column order.
    const csv = toCsv([
      Object.values(CSV_COLUMNS),
      ...lines.map((line) => COLUMN_KEYS.map((column) => line[column])),
    ]);

    const filename = `logbook-${utcDate(now())}.csv`;
    return c.body(csv, 200, {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${filename}"`,
    });
  });
}
