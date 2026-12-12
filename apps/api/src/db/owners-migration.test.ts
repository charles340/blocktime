import { expect, test } from 'bun:test';
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { migrationsFolder } from './client';

const OWNERS_MIGRATION = 2;

/** A copy of the migrations that stops before accounts were added. */
function migrationsBeforeOwners() {
  const folder = mkdtempSync(join(tmpdir(), 'blocktime-migrations-'));
  cpSync(migrationsFolder, folder, { recursive: true });
  const journalPath = join(folder, 'meta', '_journal.json');
  const journal = JSON.parse(readFileSync(journalPath, 'utf8')) as {
    entries: { idx: number }[];
  };
  journal.entries = journal.entries.filter(
    (entry) => entry.idx < OWNERS_MIGRATION,
  );
  writeFileSync(journalPath, JSON.stringify(journal));
  return folder;
}

test('a logbook from before accounts is handed to the local user', async () => {
  const before = migrationsBeforeOwners();
  const client = new PGlite();
  try {
    const db = drizzle({ client });
    await migrate(db, { migrationsFolder: before });
    await client.exec(`
      insert into aircraft (registration, type, class)
        values ('9A-DAB', 'C172', 'sep'), ('N123AB', 'PA44', 'mep');
      insert into flights (aircraft_id, departure, arrival, off_block,
          on_block, total_minutes, pilot_function, pic_name)
        values (1, 'LDZA', 'LDSP', '2026-05-01T08:00:00Z',
          '2026-05-01T09:10:00Z', 70, 'pic', 'Self');
    `);

    await migrate(db, { migrationsFolder });

    const users = await client.query('select provider, name from users');
    expect(users.rows).toEqual([{ provider: 'local', name: 'Local pilot' }]);

    const owned = await client.query<{ aircraft: number; flights: number }>(`
      select
        (select count(*)::int from aircraft where owner_id = u.id) as aircraft,
        (select count(*)::int from flights where owner_id = u.id) as flights
      from users u
    `);
    expect(owned.rows).toEqual([{ aircraft: 2, flights: 1 }]);
  } finally {
    await client.close();
    rmSync(before, { recursive: true, force: true });
  }
});

test('an empty database gets no local user from the migration', async () => {
  const client = new PGlite();
  try {
    await migrate(drizzle({ client }), { migrationsFolder });
    const users = await client.query('select id from users');
    expect(users.rows).toEqual([]);
  } finally {
    await client.close();
  }
});
