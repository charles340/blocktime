import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { findOrCreateLocalUser } from '../auth/user';
import { openDatabase, type DatabaseHandle } from './client';
import { aircraft, flights } from './schema';
import { openTestDatabase, servePostgres } from './testing';

let handle: DatabaseHandle;

beforeAll(async () => {
  handle = await openTestDatabase();
});

afterAll(async () => {
  await handle.close();
});

describe('database', () => {
  test('migrations create the tables', async () => {
    const { db } = handle;
    expect(await db.select().from(aircraft)).toEqual([]);
    expect(await db.select().from(flights)).toEqual([]);
  });

  test('a flight cannot end before it starts', async () => {
    const { db } = handle;
    const owner = await findOrCreateLocalUser(db);
    const [plane] = await db
      .insert(aircraft)
      .values({
        ownerId: owner.id,
        registration: '9A-DAB',
        type: 'C172',
        class: 'sep',
      })
      .returning();

    const insert = db.insert(flights).values({
      ownerId: owner.id,
      aircraftId: plane!.id,
      departure: 'LDZA',
      arrival: 'LDSP',
      offBlock: new Date('2026-05-01T10:00:00Z'),
      onBlock: new Date('2026-05-01T09:00:00Z'),
      totalMinutes: 60,
      pilotFunction: 'pic',
      picName: 'Self',
    });

    await expect(insert.execute()).rejects.toThrow();
  });
});

describe('a Postgres server by URL', () => {
  test('is migrated on connect and keeps its rows between connections', async () => {
    const server = await servePostgres();
    try {
      const first = await openDatabase({ url: server.url });
      const owner = await findOrCreateLocalUser(first.db);
      const [created] = await first.db
        .insert(aircraft)
        .values({
          ownerId: owner.id,
          registration: 'N123AB',
          type: 'PA28',
          class: 'sep',
        })
        .returning();
      await first.close();
      // On Linux the socket server notices the closed client a moment later
      // and turns away a connection that arrives before then.
      await Bun.sleep(250);

      // The second connect finds the migrations applied and the row in place.
      const second = await openDatabase({ url: server.url });
      const rows = await second.db.select().from(aircraft);
      await second.close();

      expect(rows).toEqual([created!]);
      expect(created!.createdAt).toBeInstanceOf(Date);
    } finally {
      await server.stop();
    }
  });
});
