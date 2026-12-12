import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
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
  test('migrations create both tables', async () => {
    const { db } = handle;
    expect(await db.select().from(aircraft)).toEqual([]);
    expect(await db.select().from(flights)).toEqual([]);
  });

  test('a flight cannot end before it starts', async () => {
    const { db } = handle;
    const [plane] = await db
      .insert(aircraft)
      .values({ registration: '9A-DAB', type: 'C172', class: 'sep' })
      .returning();

    const insert = db.insert(flights).values({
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
      const [created] = await first.db
        .insert(aircraft)
        .values({ registration: 'N123AB', type: 'PA28', class: 'sep' })
        .returning();
      await first.close();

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
