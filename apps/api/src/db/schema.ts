import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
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

// A pilot. Accounts come from an OAuth provider, except the one built-in
// user of an installation that runs without sign-in, whose provider is
// "local".
export const users = pgTable(
  'users',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    provider: text().notNull(),
    // The account id the provider gives, which stays the same when the
    // person renames their account.
    providerAccountId: text().notNull(),
    name: text().notNull(),
    avatarUrl: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique('users_provider_account').on(
      table.provider,
      table.providerAccountId,
    ),
  ],
);

export const sessions = pgTable(
  'sessions',
  {
    // SHA-256 of the token in the cookie. The token itself is not stored,
    // so a copy of this table cannot be used to sign in.
    tokenHash: text().primaryKey(),
    userId: integer()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('sessions_expires_at_idx').on(table.expiresAt)],
);

export const aircraft = pgTable(
  'aircraft',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    ownerId: integer()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    registration: text().notNull(),
    type: text().notNull(),
    class: aircraftClass().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // Two pilots can each have the same aircraft in their own list.
    unique('aircraft_owner_registration').on(table.ownerId, table.registration),
  ],
);

export const flights = pgTable(
  'flights',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    ownerId: integer()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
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
    // Time flown under instrument flight rules, the column in an EASA logbook.
    ifrMinutes: integer().notNull().default(0),
    // Time flown by sole reference to instruments, actual or simulated, which
    // is what an FAA logbook records. A two-hour IFR flight in clear air has
    // two hours of the first and none of this.
    instrumentMinutes: integer().notNull().default(0),
    crossCountryMinutes: integer().notNull().default(0),
    landingsDay: integer().notNull().default(0),
    landingsNight: integer().notNull().default(0),
    // Instrument approaches and holding patterns flown, which FAA instrument
    // currency in 14 CFR 61.57(c) counts.
    approaches: integer().notNull().default(0),
    holds: integer().notNull().default(0),
    remarks: text().notNull().default(''),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('flights_owner_off_block_idx').on(table.ownerId, table.offBlock),
    check('flights_block_order', sql`${table.onBlock} > ${table.offBlock}`),
    check(
      'flights_time_within_total',
      sql`greatest(${table.nightMinutes}, ${table.ifrMinutes}, ${table.instrumentMinutes}, ${table.crossCountryMinutes}) <= ${table.totalMinutes}`,
    ),
  ],
);

export type User = typeof users.$inferSelect;
export type Aircraft = typeof aircraft.$inferSelect;
export type Flight = typeof flights.$inferSelect;
