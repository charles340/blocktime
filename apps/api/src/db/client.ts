import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzleBunSql } from 'drizzle-orm/bun-sql';
import { migrate as migrateBunSql } from 'drizzle-orm/bun-sql/migrator';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import { migrate as migratePglite } from 'drizzle-orm/pglite/migrator';
import * as schema from './schema';

export const migrationsFolder = fileURLToPath(
  new URL('../../drizzle', import.meta.url),
);

/** The query interface the routes use, whichever driver is behind it. */
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

export type DatabaseHandle = {
  db: Database;
  close: () => Promise<void>;
};

export type DatabaseTarget =
  /** A Postgres server, which is what a hosted deployment uses. */
  | { url: string }
  /** PGlite files in a directory, or in memory when no directory is given. */
  | { dataDir?: string };

/** Connects to the database and applies pending migrations. */
export async function openDatabase(
  target: DatabaseTarget = {},
): Promise<DatabaseHandle> {
  if ('url' in target) {
    const db = drizzleBunSql({
      // Hosted Postgres is often reached through a pooler that gives each
      // transaction to a different server connection. Named prepared
      // statements from one client connection then collide on the server,
      // so they are turned off.
      connection: { url: target.url, prepare: false },
      schema,
      casing: 'snake_case',
    });
    await migrateBunSql(db, { migrationsFolder });
    return { db, close: () => db.$client.close() };
  }

  const client = new PGlite(target.dataDir);
  const db = drizzlePglite({ client, schema, casing: 'snake_case' });
  await migratePglite(db, { migrationsFolder });
  return { db, close: () => client.close() };
}
