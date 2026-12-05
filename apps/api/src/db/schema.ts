import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

// EASA class ratings: single-engine piston, multi-engine piston,
// single-engine turbine, touring motor glider.
export const aircraftClass = pgEnum('aircraft_class', [
  'sep',
  'mep',
  'set',
  'tmg',
]);

export const pilotFunction = pgEnum('pilot_function', [
  'pic',
  'copilot',
  'dual',
  'instructor',
]);

export const aircraft = pgTable('aircraft', {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  registration: text().notNull().unique(),
  type: text().notNull(),
  class: aircraftClass().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

export const flights = pgTable(
  'flights',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    aircraftId: integer()
      .notNull()
      .references(() => aircraft.id, { onDelete: 'restrict' }),
    departure: text().notNull(),
    arrival: text().notNull(),
    offBlock: timestamp({ withTimezone: true }).notNull(),
    onBlock: timestamp({ withTimezone: true }).notNull(),
    // Derived from the block times on write so totals are a plain SUM.
    totalMinutes: integer().notNull(),
    pilotFunction: pilotFunction().notNull(),
    picName: text().notNull(),
    nightMinutes: integer().notNull().default(0),
    ifrMinutes: integer().notNull().default(0),
    landingsDay: integer().notNull().default(0),
    landingsNight: integer().notNull().default(0),
    remarks: text().notNull().default(''),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('flights_off_block_idx').on(table.offBlock),
    check('flights_block_order', sql`${table.onBlock} > ${table.offBlock}`),
    check(
      'flights_time_within_total',
      sql`${table.nightMinutes} <= ${table.totalMinutes} and ${table.ifrMinutes} <= ${table.totalMinutes}`,
    ),
  ],
);

export type Aircraft = typeof aircraft.$inferSelect;
export type Flight = typeof flights.$inferSelect;
