import { createRoute, z } from '@hono/zod-openapi';
import { and, asc, count, eq, gte, max, sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import type { Database } from '../db/client';
import { aircraft, flights } from '../db/schema';
import { createRouter, json } from '../http';
import { utcDate } from '../logbook/dates';

const PeriodTotals = z
  .object({
    flights: z.number().int(),
    totalMinutes: z.number().int(),
    picMinutes: z.number().int(),
    copilotMinutes: z.number().int(),
    dualMinutes: z.number().int(),
    instructorMinutes: z.number().int(),
    nightMinutes: z.number().int(),
    ifrMinutes: z.number().int(),
    instrumentMinutes: z.number().int(),
    crossCountryMinutes: z.number().int(),
    singleEngineMinutes: z.number().int(),
    multiEngineMinutes: z.number().int(),
    landingsDay: z.number().int(),
    landingsNight: z.number().int(),
    approaches: z.number().int(),
    holds: z.number().int(),
  })
  .openapi('PeriodTotals');

const TotalsSchema = z
  .object({
    allTime: PeriodTotals,
    last12Months: PeriodTotals,
    last90Days: PeriodTotals,
    byType: z.array(
      z.object({
        type: z.string(),
        flights: z.number().int(),
        totalMinutes: z.number().int(),
        picMinutes: z.number().int(),
        lastFlown: z.iso.date().openapi({
          description: 'UTC date of the latest flight in the type',
        }),
      }),
    ),
  })
  .openapi('Totals');

const totals = createRoute({
  method: 'get',
  path: '/totals',
  tags: ['logbook'],
  responses: {
    200: json(TotalsSchema, 'Logged time and landings'),
  },
});

/** SUM that returns 0 for no rows, optionally restricted to some of them. */
function total(column: AnyPgColumn, where?: SQL) {
  return where
    ? sql<number>`coalesce(sum(${column}) filter (where ${where}), 0)::int`
    : sql<number>`coalesce(sum(${column}), 0)::int`;
}

const block = flights.totalMinutes;

// Instructors log their instruction time as PIC as well.
const isPic = sql`${flights.pilotFunction} in ('pic', 'instructor')`;

const periodColumns = {
  flights: count(),
  totalMinutes: total(block),
  picMinutes: total(block, isPic),
  copilotMinutes: total(block, sql`${flights.pilotFunction} = 'copilot'`),
  dualMinutes: total(block, sql`${flights.pilotFunction} = 'dual'`),
  instructorMinutes: total(block, sql`${flights.pilotFunction} = 'instructor'`),
  nightMinutes: total(flights.nightMinutes),
  ifrMinutes: total(flights.ifrMinutes),
  instrumentMinutes: total(flights.instrumentMinutes),
  crossCountryMinutes: total(flights.crossCountryMinutes),
  singleEngineMinutes: total(block, sql`${aircraft.class} <> 'mep'`),
  multiEngineMinutes: total(block, sql`${aircraft.class} = 'mep'`),
  landingsDay: total(flights.landingsDay),
  landingsNight: total(flights.landingsNight),
  approaches: total(flights.approaches),
  holds: total(flights.holds),
};

export function totalsRoutes(db: Database, now: () => Date) {
  async function period(ownerId: number, since?: Date) {
    const [row] = await db
      .select(periodColumns)
      .from(flights)
      .innerJoin(aircraft, eq(flights.aircraftId, aircraft.id))
      .where(
        and(
          eq(flights.ownerId, ownerId),
          since ? gte(flights.offBlock, since) : undefined,
        ),
      );
    return row!;
  }

  return createRouter().openapi(totals, async (c) => {
    const today = now();
    const ownerId = c.var.user.id;

    const yearAgo = new Date(today);
    yearAgo.setUTCMonth(yearAgo.getUTCMonth() - 12);

    const ninetyDaysAgo = new Date(today);
    ninetyDaysAgo.setUTCDate(ninetyDaysAgo.getUTCDate() - 90);

    const byType = await db
      .select({
        type: aircraft.type,
        flights: count(),
        totalMinutes: total(block),
        picMinutes: total(block, isPic),
        lastFlown: max(flights.offBlock),
      })
      .from(flights)
      .innerJoin(aircraft, eq(flights.aircraftId, aircraft.id))
      .where(eq(flights.ownerId, ownerId))
      .groupBy(aircraft.type)
      .orderBy(asc(aircraft.type));

    return c.json(
      {
        allTime: await period(ownerId),
        last12Months: await period(ownerId, yearAgo),
        last90Days: await period(ownerId, ninetyDaysAgo),
        byType: byType.map(({ lastFlown, ...row }) => ({
          ...row,
          lastFlown: utcDate(lastFlown!),
        })),
      },
      200,
    );
  });
}
