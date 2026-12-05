import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { createTestApp, type TestApp } from '../testing';

let t: TestApp;

beforeAll(async () => {
  t = await createTestApp({ now: () => new Date('2026-06-30T12:00:00Z') });
  await t.send('POST', '/api/aircraft', {
    registration: '9A-DAB',
    type: 'C172',
    class: 'sep',
  });
  await t.send('POST', '/api/aircraft', {
    registration: '9A-DMB',
    type: 'DA42',
    class: 'mep',
  });
});

afterAll(() => t.close());

function flight(aircraftId: number, date: string, landingsDay: number) {
  return {
    aircraftId,
    departure: 'LDZA',
    arrival: 'LDZA',
    offBlock: `${date}T08:00:00Z`,
    onBlock: `${date}T09:00:00Z`,
    pilotFunction: 'pic',
    picName: 'Self',
    landingsDay,
  };
}

describe('currency', () => {
  test('lists no classes before any flight is logged', async () => {
    const res = await t.send('GET', '/api/currency');
    expect(await res.json()).toEqual({
      asOf: '2026-06-30',
      windowDays: 90,
      requiredLandings: 3,
      classes: [],
    });
  });

  test('tracks each class on its own', async () => {
    await t.send('POST', '/api/flights', flight(1, '2026-06-01', 3));
    // Multi-engine flying from last year no longer counts.
    await t.send('POST', '/api/flights', flight(2, '2025-09-01', 6));

    const res = await t.send('GET', '/api/currency');
    const body = (await res.json()) as { classes: unknown[] };
    expect(body.classes).toEqual([
      {
        class: 'sep',
        landings: 3,
        nightLandings: 0,
        day: { current: true, validUntil: '2026-08-30' },
        night: { current: false, validUntil: null },
      },
      {
        class: 'mep',
        landings: 0,
        nightLandings: 0,
        day: { current: false, validUntil: null },
        night: { current: false, validUntil: null },
      },
    ]);
  });
});
