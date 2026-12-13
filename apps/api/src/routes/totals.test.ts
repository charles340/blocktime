import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { createTestApp, type TestApp } from '../testing';

let t: TestApp;

const empty = {
  flights: 0,
  totalMinutes: 0,
  picMinutes: 0,
  copilotMinutes: 0,
  dualMinutes: 0,
  instructorMinutes: 0,
  nightMinutes: 0,
  ifrMinutes: 0,
  instrumentMinutes: 0,
  crossCountryMinutes: 0,
  singleEngineMinutes: 0,
  multiEngineMinutes: 0,
  landingsDay: 0,
  landingsNight: 0,
  approaches: 0,
  holds: 0,
};

type Period = typeof empty;
type Totals = {
  allTime: Period;
  last12Months: Period;
  last90Days: Period;
  byType: {
    type: string;
    flights: number;
    totalMinutes: number;
    picMinutes: number;
    lastFlown: string;
  }[];
};

async function getTotals() {
  const res = await t.send('GET', '/api/totals');
  expect(res.status).toBe(200);
  return (await res.json()) as Totals;
}

beforeAll(async () => {
  t = await createTestApp({ now: () => new Date('2026-06-30T12:00:00Z') });
});

afterAll(() => t.close());

describe('totals', () => {
  test('are all zero for an empty logbook', async () => {
    expect(await getTotals()).toEqual({
      allTime: empty,
      last12Months: empty,
      last90Days: empty,
      byType: [],
    });
  });

  test('add up time by function, class and period', async () => {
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

    const base = { departure: 'LDZA', arrival: 'LDZA', picName: 'Self' };
    const logged = [
      // Two years back: counts for all time only.
      {
        ...base,
        aircraftId: 1,
        offBlock: '2024-05-01T08:00:00Z',
        onBlock: '2024-05-01T09:00:00Z',
        pilotFunction: 'dual',
        picName: 'Instructor',
        landingsDay: 4,
      },
      // Inside twelve months, outside ninety days.
      {
        ...base,
        aircraftId: 1,
        offBlock: '2026-01-10T08:00:00Z',
        onBlock: '2026-01-10T10:00:00Z',
        pilotFunction: 'pic',
        landingsDay: 1,
      },
      // Inside ninety days.
      {
        ...base,
        aircraftId: 2,
        offBlock: '2026-06-01T19:00:00Z',
        onBlock: '2026-06-01T20:30:00Z',
        pilotFunction: 'instructor',
        nightMinutes: 40,
        ifrMinutes: 90,
        instrumentMinutes: 30,
        crossCountryMinutes: 90,
        landingsNight: 2,
        approaches: 2,
        holds: 1,
      },
      {
        ...base,
        aircraftId: 2,
        offBlock: '2026-06-02T09:00:00Z',
        onBlock: '2026-06-02T09:45:00Z',
        pilotFunction: 'copilot',
        landingsDay: 1,
      },
    ];
    for (const body of logged) {
      const res = await t.send('POST', '/api/flights', body);
      expect(res.status).toBe(201);
    }

    const totals = await getTotals();

    expect(totals.allTime).toEqual({
      flights: 4,
      totalMinutes: 315,
      picMinutes: 210,
      copilotMinutes: 45,
      dualMinutes: 60,
      instructorMinutes: 90,
      nightMinutes: 40,
      ifrMinutes: 90,
      instrumentMinutes: 30,
      crossCountryMinutes: 90,
      singleEngineMinutes: 180,
      multiEngineMinutes: 135,
      landingsDay: 6,
      landingsNight: 2,
      approaches: 2,
      holds: 1,
    });
    expect(totals.last12Months).toMatchObject({
      flights: 3,
      totalMinutes: 255,
    });
    expect(totals.last90Days).toMatchObject({
      flights: 2,
      totalMinutes: 135,
      picMinutes: 90,
    });
    expect(totals.byType).toEqual([
      {
        type: 'C172',
        flights: 2,
        totalMinutes: 180,
        picMinutes: 120,
        lastFlown: '2026-01-10',
      },
      {
        type: 'DA42',
        flights: 2,
        totalMinutes: 135,
        picMinutes: 90,
        lastFlown: '2026-06-02',
      },
    ]);
  });
});
