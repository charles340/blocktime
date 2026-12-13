import { createRoute, z } from '@hono/zod-openapi';
import { and, asc, count, eq, ne } from 'drizzle-orm';
import type { Database } from '../db/client';
import { aircraft, aircraftClass, flights } from '../db/schema';
import { createRouter, ErrorSchema, IdParam, json } from '../http';

export const AircraftSchema = z
  .object({
    id: z.number().int(),
    registration: z.string(),
    type: z.string(),
    class: z.enum(aircraftClass.enumValues),
  })
  .openapi('Aircraft');

export const AircraftInput = z
  .object({
    registration: z
      .string()
      .trim()
      .toUpperCase()
      .max(10)
      .regex(/^[A-Z0-9]+(-[A-Z0-9]+)?$/, 'Expected a mark such as 9A-DAB')
      .openapi({ example: '9A-DAB' }),
    type: z.string().trim().min(1).max(40).openapi({ example: 'C172' }),
    class: z.enum(aircraftClass.enumValues),
  })
  .openapi('AircraftInput');

export const aircraftColumns = {
  id: aircraft.id,
  registration: aircraft.registration,
  type: aircraft.type,
  class: aircraft.class,
};

const list = createRoute({
  method: 'get',
  path: '/aircraft',
  tags: ['aircraft'],
  responses: {
    200: json(z.array(AircraftSchema), 'All aircraft, by registration'),
  },
});

const create = createRoute({
  method: 'post',
  path: '/aircraft',
  tags: ['aircraft'],
  request: {
    body: { content: { 'application/json': { schema: AircraftInput } } },
  },
  responses: {
    201: json(AircraftSchema, 'The new aircraft'),
    400: json(ErrorSchema, 'The body failed validation'),
    409: json(ErrorSchema, 'The registration is already in use'),
  },
});

const update = createRoute({
  method: 'put',
  path: '/aircraft/{id}',
  tags: ['aircraft'],
  request: {
    params: IdParam,
    body: { content: { 'application/json': { schema: AircraftInput } } },
  },
  responses: {
    200: json(AircraftSchema, 'The updated aircraft'),
    400: json(ErrorSchema, 'The body failed validation'),
    404: json(ErrorSchema, 'No aircraft with this id'),
    409: json(ErrorSchema, 'The registration is already in use'),
  },
});

const remove = createRoute({
  method: 'delete',
  path: '/aircraft/{id}',
  tags: ['aircraft'],
  request: { params: IdParam },
  responses: {
    204: { description: 'Deleted' },
    404: json(ErrorSchema, 'No aircraft with this id'),
    409: json(ErrorSchema, 'Flights are logged on this aircraft'),
  },
});

export function aircraftRoutes(db: Database) {
  async function registrationTaken(
    ownerId: number,
    registration: string,
    exceptId?: number,
  ) {
    const [row] = await db
      .select({ id: aircraft.id })
      .from(aircraft)
      .where(
        and(
          eq(aircraft.ownerId, ownerId),
          eq(aircraft.registration, registration),
          exceptId === undefined ? undefined : ne(aircraft.id, exceptId),
        ),
      )
      .limit(1);
    return row !== undefined;
  }

  return createRouter()
    .openapi(list, async (c) => {
      const rows = await db
        .select(aircraftColumns)
        .from(aircraft)
        .where(eq(aircraft.ownerId, c.var.user.id))
        .orderBy(asc(aircraft.registration));
      return c.json(rows, 200);
    })
    .openapi(create, async (c) => {
      const input = c.req.valid('json');
      const ownerId = c.var.user.id;
      if (await registrationTaken(ownerId, input.registration)) {
        return c.json({ error: `${input.registration} already exists` }, 409);
      }
      const [row] = await db
        .insert(aircraft)
        .values({ ...input, ownerId })
        .returning(aircraftColumns);
      return c.json(row!, 201);
    })
    .openapi(update, async (c) => {
      const { id } = c.req.valid('param');
      const input = c.req.valid('json');
      const ownerId = c.var.user.id;
      if (await registrationTaken(ownerId, input.registration, id)) {
        return c.json({ error: `${input.registration} already exists` }, 409);
      }
      const [row] = await db
        .update(aircraft)
        .set(input)
        .where(and(eq(aircraft.id, id), eq(aircraft.ownerId, ownerId)))
        .returning(aircraftColumns);
      if (!row) return c.json({ error: 'Aircraft not found' }, 404);
      return c.json(row, 200);
    })
    .openapi(remove, async (c) => {
      const { id } = c.req.valid('param');
      const ownerId = c.var.user.id;
      const [used] = await db
        .select({ flights: count() })
        .from(flights)
        .where(and(eq(flights.aircraftId, id), eq(flights.ownerId, ownerId)));
      if (used && used.flights > 0) {
        return c.json(
          { error: 'Aircraft has logged flights and cannot be deleted' },
          409,
        );
      }
      const deleted = await db
        .delete(aircraft)
        .where(and(eq(aircraft.id, id), eq(aircraft.ownerId, ownerId)))
        .returning({ id: aircraft.id });
      if (deleted.length === 0) {
        return c.json({ error: 'Aircraft not found' }, 404);
      }
      return c.body(null, 204);
    });
}
