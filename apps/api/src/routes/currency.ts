import { createRoute, z } from '@hono/zod-openapi';
import { and, asc, eq, gt, gte, ne, or } from 'drizzle-orm';
import type { Database } from '../db/client';
import { aircraft, flights } from '../db/schema';
import { createRouter, ErrorSchema, json } from '../http';
import {
  addDays,
  CURRENCY_GROUPS,
  currencyGroup,
  passengerCurrency,
  RULES,
  RULESETS,
  WINDOW_DAYS,
  type CurrencyGroup,
  type LandingEntry,
} from '../logbook/currency';
import {
  instrumentCurrency,
  REQUIRED_APPROACHES,
  REQUIRED_HOLDS,
} from '../logbook/instrument-currency';

const Status = z.object({
  current: z.boolean(),
  validUntil: z.iso.date().nullable(),
});

const InstrumentSchema = z
  .object({
    since: z.iso.date().openapi({
      description: 'First day of the six calendar months before this one',
    }),
    approaches: z.number().int(),
    holds: z.number().int(),
    requiredApproaches: z.number().int(),
    requiredHolds: z.number().int(),
    current: z.boolean(),
    validUntil: z.iso.date().nullable().openapi({
      description:
        'Last day of currency from the logged flights, in the past when it has lapsed, and null when it was never met',
    }),
    regainBy: z.iso.date().nullable().openapi({
      description:
        'Last day the missing experience can be flown with a safety pilot, after which an instrument proficiency check is needed',
    }),
  })
  .openapi('InstrumentCurrency');

const CurrencySchema = z
  .object({
    rules: z.enum(RULESETS),
    asOf: z.iso.date(),
    windowDays: z.number().int(),
    requiredLandings: z.number().int(),
    requiredNightLandings: z.number().int(),
    groups: z.array(
      z.object({
        group: z.enum(CURRENCY_GROUPS).openapi({
          description:
            'EASA class rating (sep, mep, set, tmg) or FAA category and class (asel, amel, glider)',
        }),
        landings: z.number().int(),
        nightLandings: z.number().int(),
        day: Status,
        night: Status,
      }),
    ),
    instrument: InstrumentSchema.nullable().openapi({
      description:
        'FAA 14 CFR 61.57(c) in aeroplanes. Null under EASA rules and when no approaches or holds are logged.',
    }),
  })
  .openapi('Currency');

const currency = createRoute({
  method: 'get',
  path: '/currency',
  tags: ['logbook'],
  description:
    'Recent experience for carrying passengers, under EASA FCL.060(b) or FAA 14 CFR 61.57(a) and (b), and under FAA rules for instrument flight, 61.57(c). Dates are UTC.',
  request: {
    query: z.object({
      rules: z.enum(RULESETS).default('easa'),
    }),
  },
  responses: {
    200: json(CurrencySchema, 'One entry for each group with logged flights'),
    400: json(ErrorSchema, 'Unknown ruleset'),
  },
});

export function currencyRoutes(db: Database, now: () => Date) {
  return createRouter().openapi(currency, async (c) => {
    const { rules } = c.req.valid('query');
    const ownerId = c.var.user.id;
    const today = now().toISOString().slice(0, 10);
    const windowStart = new Date(`${addDays(today, -WINDOW_DAYS)}T00:00:00Z`);

    // Every class ever flown is listed, so one with no recent landings still
    // appears, marked as lapsed.
    const flown = await db
      .selectDistinct({ class: aircraft.class })
      .from(flights)
      .innerJoin(aircraft, eq(flights.aircraftId, aircraft.id))
      .where(eq(flights.ownerId, ownerId))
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
      .where(
        and(eq(flights.ownerId, ownerId), gte(flights.offBlock, windowStart)),
      );

    // A Map keeps insertion order, so groups come out in class order.
    const byGroup = new Map<CurrencyGroup, LandingEntry[]>();
    for (const row of flown) {
      byGroup.set(currencyGroup(rules, row.class), []);
    }
    for (const row of recent) {
      byGroup.get(currencyGroup(rules, row.class))?.push({
        date: row.offBlock.toISOString().slice(0, 10),
        landingsDay: row.landingsDay,
        landingsNight: row.landingsNight,
      });
    }

    // Gliders have their own instrument rules in 61.57(c), so touring motor
    // gliders are left out. Older flights matter too: they show when currency
    // lapsed and whether it can still be regained without a check.
    const instrumentFlights =
      rules === 'faa'
        ? await db
            .select({
              offBlock: flights.offBlock,
              approaches: flights.approaches,
              holds: flights.holds,
            })
            .from(flights)
            .innerJoin(aircraft, eq(flights.aircraftId, aircraft.id))
            .where(
              and(
                eq(flights.ownerId, ownerId),
                ne(aircraft.class, 'tmg'),
                or(gt(flights.approaches, 0), gt(flights.holds, 0)),
              ),
            )
        : [];
    const instrument =
      instrumentFlights.length === 0
        ? null
        : {
            ...instrumentCurrency(
              instrumentFlights.map((row) => ({
                date: row.offBlock.toISOString().slice(0, 10),
                approaches: row.approaches,
                holds: row.holds,
              })),
              today,
            ),
            requiredApproaches: REQUIRED_APPROACHES,
            requiredHolds: REQUIRED_HOLDS,
          };

    return c.json(
      {
        rules,
        asOf: today,
        windowDays: WINDOW_DAYS,
        requiredLandings: RULES[rules].landings,
        requiredNightLandings: RULES[rules].nightLandings,
        groups: [...byGroup].map(([group, entries]) => ({
          group,
          ...passengerCurrency(entries, today, rules),
        })),
        instrument,
      },
      200,
    );
  });
}
