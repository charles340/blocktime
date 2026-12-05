import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from './schema';

const migrationsFolder = fileURLToPath(
  new URL('../../drizzle', import.meta.url),
);

/**
 * Opens the database and applies pending migrations. With no directory the
 * data lives in memory, which is what the tests use.
 */
export async function openDatabase(dataDir?: string) {
  const client = new PGlite(dataDir);
  const db = drizzle({ client, schema, casing: 'snake_case' });
  await migrate(db, { migrationsFolder });
  return db;
}

export type Database = Awaited<ReturnType<typeof openDatabase>>;
