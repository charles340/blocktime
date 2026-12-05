import { createRoute, z } from '@hono/zod-openapi';
import { asc, eq, gte } from 'drizzle-orm';
import type { Database } from '../db/client';
import { aircraft, aircraftClass, flights } from '../db/schema';
import { createRouter, json } from '../http';
import {
  addDays,
  passengerCurrency,
  REQUIRED_LANDINGS,
  WINDOW_DAYS,
  type LandingEntry,
} from '../logbook/currency';

const Status = z.object({
  current: z.boolean(),
  validUntil: z.iso.date().nullable(),
});

const CurrencySchema = z
  .object({
    asOf: z.iso.date(),
    windowDays: z.number().int(),
    requiredLandings: z.number().int(),
    classes: z.array(
      z.object({
        class: z.enum(aircraftClass.enumValues),
        landings: z.number().int(),
        nightLandings: z.number().int(),
        day: Status,
        night: Status,
      }),
    ),
  })
  .openapi('Currency');

const currency = createRoute({
  method: 'get',
  path: '/currency',
  tags: ['logbook'],
  description:
    'Passenger-carrying recent experience per aircraft class (EASA FCL.060). Dates are UTC.',
  responses: {
    200: json(CurrencySchema, 'One entry for each class with logged flights'),
  },
});

export function currencyRoutes(db: Database, now: () => Date) {
  return createRouter().openapi(currency, async (c) => {
    const today = now().toISOString().slice(0, 10);
    const windowStart = new Date(`${addDays(today, -WINDOW_DAYS)}T00:00:00Z`);

    // Every class ever flown is listed, so a class with no recent landings
    // still appears, marked as lapsed.
    const flown = await db
      .selectDistinct({ class: aircraft.class })
      .from(flights)
      .innerJoin(aircraft, eq(flights.aircraftId, aircraft.id))
      .orderBy(asc(aircraft.class));

    const recent = await db
      .select({
        class: aircraft.class,
        offBlock: flights.offBlock,
        landingsDay: flights.landingsDay,
        landingsNight: flights.landingsNight,
      })
      .from(flights)
      .innerJoin(aircraft, eq(flights.aircraftId, aircraft.id))
      .where(gte(flights.offBlock, windowStart));

    const byClass = new Map<string, LandingEntry[]>();
    for (const row of recent) {
      const entries = byClass.get(row.class) ?? [];
      entries.push({
        date: row.offBlock.toISOString().slice(0, 10),
        landingsDay: row.landingsDay,
        landingsNight: row.landingsNight,
      });
      byClass.set(row.class, entries);
    }

    return c.json(
      {
        asOf: today,
        windowDays: WINDOW_DAYS,
        requiredLandings: REQUIRED_LANDINGS,
        classes: flown.map((row) => ({
          class: row.class,
          ...passengerCurrency(byClass.get(row.class) ?? [], today),
        })),
      },
      200,
    );
  });
}
