import { createRoute, z } from '@hono/zod-openapi';
import { eq } from 'drizzle-orm';
import type { Database } from '../db/client';
import { aircraft, flights } from '../db/schema';
import { createRouter, ErrorSchema, json } from '../http';
import { blockMinutes } from '../logbook/block-time';
import { parseCsv, plainCell } from '../logbook/csv';
import { parseDuration } from '../logbook/duration';
import { AircraftInput } from './aircraft';
import { FlightInput } from './flights';

/** A logbook of a few thousand flights is well under a megabyte. */
export const MAX_IMPORT_BYTES = 4 * 1024 * 1024;
const MAX_ISSUES = 50;
const INSERT_BATCH = 500;
const DAY_MS = 24 * 60 * 60 * 1000;
// Decimal hours are rounded to tenths, six minutes apart, so a part of a
// flight written that way can come out up to three minutes longer than the
// whole flight.
const TENTH_SLACK_MINUTES = 3;

// The columns Export CSV writes. Total is not read, as it follows from the
// block times.
const COLUMNS = {
  date: 'Date',
  registration: 'Registration',
  type: 'Type',
  class: 'Class',
  departure: 'From',
  offBlock: 'Off block (UTC)',
  arrival: 'To',
  onBlock: 'On block (UTC)',
  pilotFunction: 'Function',
  picName: 'PIC',
  nightMinutes: 'Night',
  ifrMinutes: 'IFR',
  instrumentMinutes: 'Instrument',
  crossCountryMinutes: 'Cross-country',
  landingsDay: 'Day landings',
  landingsNight: 'Night landings',
  approaches: 'Approaches',
  holds: 'Holds',
  remarks: 'Remarks',
} as const;
type Column = keyof typeof COLUMNS;

const REQUIRED: Column[] = [
  'date',
  'registration',
  'type',
  'class',
  'departure',
  'offBlock',
  'arrival',
  'onBlock',
  'pilotFunction',
  'picName',
];
const TIMES = [
  'nightMinutes',
  'ifrMinutes',
  'instrumentMinutes',
  'crossCountryMinutes',
] as const;
// Counts are 0 when the column is missing, as in files exported before
// approaches and holds were logged.
const COUNTS = ['landingsDay', 'landingsNight', 'approaches', 'holds'] as const;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;

type Issue = { path: string; message: string };
type ImportRow = {
  flight: z.infer<typeof FlightInput>;
  aircraft: z.infer<typeof AircraftInput>;
};

const ImportResultSchema = z
  .object({
    imported: z.number().int(),
    skipped: z.number().int().openapi({
      description:
        'Flights already in the logbook, with the same aircraft and off-block time',
    }),
    aircraftAdded: z.number().int(),
  })
  .openapi('ImportResult');

const importCsv = createRoute({
  method: 'post',
  path: '/import/flights.csv',
  tags: ['flights'],
  description:
    'Reads a file written by GET /api/export/flights.csv, under either ruleset. Every row is checked first, and when one fails nothing is saved. Registrations not in the logbook are added as aircraft.',
  request: {
    body: {
      required: true,
      content: { 'text/csv': { schema: z.string() } },
    },
  },
  responses: {
    200: json(ImportResultSchema, 'The flights are in the logbook'),
    400: json(ErrorSchema, 'The file has problems, and nothing was saved'),
  },
});

function columnName(field: PropertyKey | undefined) {
  return typeof field === 'string' && field in COLUMNS
    ? COLUMNS[field as Column]
    : 'Row';
}

/** Checks every row and turns it into an aircraft and a flight. */
function readRows(rows: string[][], header: string[]) {
  const position = new Map(header.map((name, i) => [name.trim(), i]));
  const issues: Issue[] = [];
  const parsed: ImportRow[] = [];

  rows.forEach((cells, i) => {
    // The header is row 1, as a spreadsheet numbers it.
    const row = i + 2;
    const fail = (field: PropertyKey | undefined, message: string) =>
      issues.push({ path: `row ${row}, ${columnName(field)}`, message });
    const cell = (column: Column) => {
      const at = position.get(COLUMNS[column]);
      return at === undefined ? '' : plainCell(cells[at] ?? '').trim();
    };

    const date = cell('date');
    const off = cell('offBlock');
    const on = cell('onBlock');
    if (!DATE.test(date) || Number.isNaN(Date.parse(date))) {
      return fail('date', 'Expected a date such as 2026-05-01');
    }
    if (!CLOCK.test(off)) return fail('offBlock', 'Expected a time like 08:00');
    if (!CLOCK.test(on)) return fail('onBlock', 'Expected a time like 09:10');

    const offBlock = new Date(`${date}T${off}:00Z`);
    let onBlock = new Date(`${date}T${on}:00Z`);
    // The file has one date per flight. An on-block time that is not after
    // the off-block time is on the next day.
    if (onBlock <= offBlock) onBlock = new Date(onBlock.getTime() + DAY_MS);
    const total = blockMinutes(offBlock, onBlock);

    const times: Partial<Record<(typeof TIMES)[number], number>> = {};
    for (const field of TIMES) {
      const minutes = parseDuration(cell(field));
      if (minutes === undefined) {
        fail(field, 'Expected a time such as 1:30 or 1.5');
      } else {
        const over = minutes - total;
        times[field] =
          over > 0 && over <= TENTH_SLACK_MINUTES ? total : minutes;
      }
    }

    const counts: Partial<Record<(typeof COUNTS)[number], number>> = {};
    for (const field of COUNTS) {
      const text = cell(field);
      if (text !== '' && !/^\d+$/.test(text)) {
        fail(field, 'Expected a whole number');
      } else {
        counts[field] = text === '' ? 0 : Number(text);
      }
    }

    const flight = FlightInput.safeParse({
      // Placeholder until the registration is looked up.
      aircraftId: 1,
      departure: cell('departure'),
      arrival: cell('arrival'),
      offBlock: offBlock.toISOString(),
      onBlock: onBlock.toISOString(),
      pilotFunction: cell('pilotFunction').toLowerCase(),
      picName: cell('picName'),
      ...times,
      ...counts,
      remarks: cell('remarks'),
    });
    const plane = AircraftInput.safeParse({
      registration: cell('registration'),
      type: cell('type'),
      class: cell('class').toLowerCase(),
    });

    if (!flight.success) {
      for (const issue of flight.error.issues)
        fail(issue.path[0], issue.message);
    }
    if (!plane.success) {
      for (const issue of plane.error.issues)
        fail(issue.path[0], issue.message);
    }
    if (flight.success && plane.success) {
      parsed.push({ flight: flight.data, aircraft: plane.data });
    }
  });

  return { parsed, issues };
}

const flightKey = (aircraftId: number, offBlock: Date) =>
  `${aircraftId}|${offBlock.toISOString()}`;

export function importRoutes(db: Database) {
  return createRouter().openapi(importCsv, async (c) => {
    const ownerId = c.var.user.id;
    const [header, ...rows] = parseCsv(await c.req.text());
    if (!header) return c.json({ error: 'The file is empty' }, 400);

    const names = new Set(header.map((name) => name.trim()));
    const missing = REQUIRED.map((column) => COLUMNS[column]).filter(
      (name) => !names.has(name),
    );
    if (missing.length > 0) {
      return c.json(
        {
          error: `The file has no ${missing.join(', ')} column. Use a file made with Export CSV.`,
        },
        400,
      );
    }

    const { parsed, issues } = readRows(rows, header);
    if (issues.length > 0) {
      return c.json(
        {
          error: `Found ${issues.length} ${issues.length === 1 ? 'problem' : 'problems'} in the file, so nothing was imported.`,
          issues: issues.slice(0, MAX_ISSUES),
        },
        400,
      );
    }

    const result = await db.transaction(async (tx) => {
      const owned = await tx
        .select({ id: aircraft.id, registration: aircraft.registration })
        .from(aircraft)
        .where(eq(aircraft.ownerId, ownerId));
      const ids = new Map(owned.map((row) => [row.registration, row.id]));

      let aircraftAdded = 0;
      for (const { aircraft: plane } of parsed) {
        if (ids.has(plane.registration)) continue;
        const [added] = await tx
          .insert(aircraft)
          .values({ ...plane, ownerId })
          .returning({ id: aircraft.id });
        ids.set(plane.registration, added!.id);
        aircraftAdded++;
      }

      // Importing the same file twice, or a file that overlaps the
      // logbook, does not log a flight twice.
      const existing = await tx
        .select({ aircraftId: flights.aircraftId, offBlock: flights.offBlock })
        .from(flights)
        .where(eq(flights.ownerId, ownerId));
      const seen = new Set(
        existing.map((row) => flightKey(row.aircraftId, row.offBlock)),
      );

      const values = [];
      for (const { flight, aircraft: plane } of parsed) {
        const aircraftId = ids.get(plane.registration)!;
        const offBlock = new Date(flight.offBlock);
        const onBlock = new Date(flight.onBlock);
        const key = flightKey(aircraftId, offBlock);
        if (seen.has(key)) continue;
        seen.add(key);
        values.push({
          ...flight,
          aircraftId,
          offBlock,
          onBlock,
          totalMinutes: blockMinutes(offBlock, onBlock),
          ownerId,
        });
      }
      for (let i = 0; i < values.length; i += INSERT_BATCH) {
        await tx.insert(flights).values(values.slice(i, i + INSERT_BATCH));
      }

      return {
        imported: values.length,
        skipped: parsed.length - values.length,
        aircraftAdded,
      };
    });

    return c.json(result, 200);
  });
}
