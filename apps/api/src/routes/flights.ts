import { createRoute, z } from '@hono/zod-openapi';
import { and, desc, eq, gte, ilike, lt, or } from 'drizzle-orm';
import type { Database } from '../db/client';
import { aircraft, flights, pilotFunction } from '../db/schema';
import { createRouter, ErrorSchema, IdParam, json } from '../http';
import { LocationCode } from '../locations';
import { blockMinutes, MAX_BLOCK_MINUTES } from '../logbook/block-time';
import { aircraftColumns, AircraftSchema } from './aircraft';

export const FlightSchema = z
  .object({
    id: z.number().int(),
    aircraft: AircraftSchema,
    departure: z.string(),
    arrival: z.string(),
    offBlock: z.iso.datetime(),
    onBlock: z.iso.datetime(),
    totalMinutes: z.number().int(),
    pilotFunction: z.enum(pilotFunction.enumValues),
    picName: z.string(),
    nightMinutes: z.number().int(),
    ifrMinutes: z.number().int(),
    instrumentMinutes: z.number().int(),
    crossCountryMinutes: z.number().int(),
    landingsDay: z.number().int(),
    landingsNight: z.number().int(),
    approaches: z.number().int(),
    holds: z.number().int(),
    remarks: z.string(),
  })
  .openapi('Flight');

const minutes = z.number().int().min(0).default(0);
const count = z.number().int().min(0).max(99).default(0);

/** Times that are a part of the block time and so cannot be longer than it. */
export const PARTIAL_TIMES = [
  'nightMinutes',
  'ifrMinutes',
  'instrumentMinutes',
  'crossCountryMinutes',
] as const;

export const FlightInput = z
  .object({
    aircraftId: z.number().int().positive(),
    departure: LocationCode,
    arrival: LocationCode,
    offBlock: z.iso
      .datetime({ offset: true })
      .openapi({ example: '2026-05-01T08:00:00Z' }),
    onBlock: z.iso
      .datetime({ offset: true })
      .openapi({ example: '2026-05-01T09:10:00Z' }),
    pilotFunction: z.enum(pilotFunction.enumValues),
    picName: z.string().trim().min(1).max(80),
    nightMinutes: minutes,
    ifrMinutes: minutes.openapi({
      description: 'Time under instrument flight rules (EASA logbook column)',
    }),
    instrumentMinutes: minutes.openapi({
      description:
        'Time by sole reference to instruments, actual or simulated (FAA logbook column)',
    }),
    crossCountryMinutes: minutes,
    landingsDay: count,
    landingsNight: count,
    approaches: count.openapi({
      description: 'Instrument approaches flown, for FAA 14 CFR 61.57(c)',
    }),
    holds: count.openapi({
      description: 'Holding patterns flown, for FAA 14 CFR 61.57(c)',
    }),
    remarks: z.string().trim().max(500).default(''),
  })
  .superRefine((flight, ctx) => {
    const total = blockMinutes(
      new Date(flight.offBlock),
      new Date(flight.onBlock),
    );
    if (total <= 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['onBlock'],
        message: 'On-block must be after off-block',
      });
      return;
    }
    if (total > MAX_BLOCK_MINUTES) {
      ctx.addIssue({
        code: 'custom',
        path: ['onBlock'],
        message: 'Block time cannot be longer than 24 hours',
      });
      return;
    }
    for (const field of PARTIAL_TIMES) {
      if (flight[field] > total) {
        ctx.addIssue({
          code: 'custom',
          path: [field],
          message: 'Cannot be longer than the block time',
        });
      }
    }
  })
  .openapi('FlightInput');

export const ListQuery = z.object({
  from: z.iso.date().optional().openapi({
    description: 'First UTC date to include',
    example: '2026-01-01',
  }),
  to: z.iso.date().optional().openapi({
    description: 'Last UTC date to include',
    example: '2026-12-31',
  }),
  aircraftId: z.coerce.number().int().positive().optional(),
  q: z.string().trim().max(80).optional().openapi({
    description:
      'Text to find in the airports, registration, type, PIC name or remarks, in any case',
    example: 'LDSP',
  }),
});

export const flightColumns = {
  id: flights.id,
  aircraft: aircraftColumns,
  departure: flights.departure,
  arrival: flights.arrival,
  offBlock: flights.offBlock,
  onBlock: flights.onBlock,
  totalMinutes: flights.totalMinutes,
  pilotFunction: flights.pilotFunction,
  picName: flights.picName,
  nightMinutes: flights.nightMinutes,
  ifrMinutes: flights.ifrMinutes,
  instrumentMinutes: flights.instrumentMinutes,
  crossCountryMinutes: flights.crossCountryMinutes,
  landingsDay: flights.landingsDay,
  landingsNight: flights.landingsNight,
  approaches: flights.approaches,
  holds: flights.holds,
  remarks: flights.remarks,
};

const body = { content: { 'application/json': { schema: FlightInput } } };

const list = createRoute({
  method: 'get',
  path: '/flights',
  tags: ['flights'],
  request: { query: ListQuery },
  responses: {
    200: json(z.array(FlightSchema), 'Flights, most recent first'),
    400: json(ErrorSchema, 'A filter failed validation'),
  },
});

const create = createRoute({
  method: 'post',
  path: '/flights',
  tags: ['flights'],
  request: { body },
  responses: {
    201: json(FlightSchema, 'The logged flight'),
    400: json(ErrorSchema, 'The body failed validation'),
  },
});

const get = createRoute({
  method: 'get',
  path: '/flights/{id}',
  tags: ['flights'],
  request: { params: IdParam },
  responses: {
    200: json(FlightSchema, 'The flight'),
    404: json(ErrorSchema, 'No flight with this id'),
  },
});

const update = createRoute({
  method: 'put',
  path: '/flights/{id}',
  tags: ['flights'],
  request: { params: IdParam, body },
  responses: {
    200: json(FlightSchema, 'The updated flight'),
    400: json(ErrorSchema, 'The body failed validation'),
    404: json(ErrorSchema, 'No flight with this id'),
  },
});

const remove = createRoute({
  method: 'delete',
  path: '/flights/{id}',
  tags: ['flights'],
  request: { params: IdParam },
  responses: {
    204: { description: 'Deleted' },
    404: json(ErrorSchema, 'No flight with this id'),
  },
});

const unknownAircraft = {
  error: 'Invalid request',
  issues: [{ path: 'aircraftId', message: 'Unknown aircraft' }],
};

/** Start of the UTC day after the given YYYY-MM-DD date. */
function dayAfter(date: string): Date {
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next;
}

/** Matches text anywhere in a column. % and _ in it are taken literally. */
function contains(text: string) {
  return `%${text.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

/**
 * The WHERE clause for one pilot's flights and the list filters. Dates are
 * whole UTC days. The query has to join the aircraft for the text search.
 */
export function flightFilter(
  ownerId: number,
  { from, to, aircraftId, q }: z.infer<typeof ListQuery> = {},
) {
  const pattern = q ? contains(q) : undefined;
  return and(
    eq(flights.ownerId, ownerId),
    from ? gte(flights.offBlock, new Date(`${from}T00:00:00Z`)) : undefined,
    to ? lt(flights.offBlock, dayAfter(to)) : undefined,
    aircraftId ? eq(flights.aircraftId, aircraftId) : undefined,
    pattern
      ? or(
          ilike(flights.departure, pattern),
          ilike(flights.arrival, pattern),
          ilike(aircraft.registration, pattern),
          ilike(aircraft.type, pattern),
          ilike(flights.picName, pattern),
          ilike(flights.remarks, pattern),
        )
      : undefined,
  );
}

/** The validated input as the columns of a flights row. */
export function flightRow(input: z.infer<typeof FlightInput>) {
  const offBlock = new Date(input.offBlock);
  const onBlock = new Date(input.onBlock);
  return {
    ...input,
    offBlock,
    onBlock,
    totalMinutes: blockMinutes(offBlock, onBlock),
  };
}

export function flightRoutes(db: Database) {
  const selectFlights = () =>
    db
      .select(flightColumns)
      .from(flights)
      .innerJoin(aircraft, eq(flights.aircraftId, aircraft.id));

  async function findFlight(ownerId: number, id: number) {
    const [row] = await selectFlights()
      .where(and(eq(flights.id, id), eq(flights.ownerId, ownerId)))
      .limit(1);
    return row;
  }

  async function aircraftExists(ownerId: number, id: number) {
    const [row] = await db
      .select({ id: aircraft.id })
      .from(aircraft)
      .where(and(eq(aircraft.id, id), eq(aircraft.ownerId, ownerId)))
      .limit(1);
    return row !== undefined;
  }

  return createRouter()
    .openapi(list, async (c) => {
      const rows = await selectFlights()
        .where(flightFilter(c.var.user.id, c.req.valid('query')))
        .orderBy(desc(flights.offBlock), desc(flights.id));
      return c.json(rows, 200);
    })
    .openapi(create, async (c) => {
      const input = c.req.valid('json');
      const ownerId = c.var.user.id;
      if (!(await aircraftExists(ownerId, input.aircraftId))) {
        return c.json(unknownAircraft, 400);
      }
      const [inserted] = await db
        .insert(flights)
        .values({ ...flightRow(input), ownerId })
        .returning({ id: flights.id });
      const flight = await findFlight(ownerId, inserted!.id);
      return c.json(flight!, 201);
    })
    .openapi(get, async (c) => {
      const flight = await findFlight(c.var.user.id, c.req.valid('param').id);
      if (!flight) return c.json({ error: 'Flight not found' }, 404);
      return c.json(flight, 200);
    })
    .openapi(update, async (c) => {
      const { id } = c.req.valid('param');
      const input = c.req.valid('json');
      const ownerId = c.var.user.id;
      if (!(await aircraftExists(ownerId, input.aircraftId))) {
        return c.json(unknownAircraft, 400);
      }
      const updated = await db
        .update(flights)
        .set(flightRow(input))
        .where(and(eq(flights.id, id), eq(flights.ownerId, ownerId)))
        .returning({ id: flights.id });
      if (updated.length === 0) {
        return c.json({ error: 'Flight not found' }, 404);
      }
      const flight = await findFlight(ownerId, id);
      return c.json(flight!, 200);
    })
    .openapi(remove, async (c) => {
      const deleted = await db
        .delete(flights)
        .where(
          and(
            eq(flights.id, c.req.valid('param').id),
            eq(flights.ownerId, c.var.user.id),
          ),
        )
        .returning({ id: flights.id });
      if (deleted.length === 0) {
        return c.json({ error: 'Flight not found' }, 404);
      }
      return c.body(null, 204);
    });
}
