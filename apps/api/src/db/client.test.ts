import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { openDatabase, type Database } from './client';
import { aircraft, flights } from './schema';

let db: Database;

beforeAll(async () => {
  db = await openDatabase();
});

afterAll(async () => {
  await db.$client.close();
});

describe('database', () => {
  test('migrations create both tables', async () => {
    expect(await db.select().from(aircraft)).toEqual([]);
    expect(await db.select().from(flights)).toEqual([]);
  });

  test('a flight cannot end before it starts', async () => {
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
