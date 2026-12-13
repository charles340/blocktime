import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { createTestApp, type TestApp } from '../testing';

let t: TestApp;

beforeAll(async () => {
  t = await createTestApp({ now: () => new Date('2026-06-30T12:00:00Z') });
  const fleet = [
    { registration: '9A-DAB', type: 'C172', class: 'sep' },
    { registration: '9A-DMB', type: 'DA42', class: 'mep' },
    { registration: 'N208EX', type: 'C208', class: 'set' },
  ];
  for (const plane of fleet) {
    await t.send('POST', '/api/aircraft', plane);
  }
});

afterAll(() => t.close());

function flight(
  aircraftId: number,
  date: string,
  landingsDay: number,
  landingsNight = 0,
) {
  return {
    aircraftId,
    departure: 'LDZA',
    arrival: 'LDZA',
    offBlock: `${date}T08:00:00Z`,
    onBlock: `${date}T09:00:00Z`,
    pilotFunction: 'pic',
    picName: 'Self',
    landingsDay,
    landingsNight,
  };
}

type Body = {
  rules: string;
  requiredNightLandings: number;
  groups: unknown[];
  instrument: unknown;
};

describe('currency', () => {
  test('lists no groups before any flight is logged', async () => {
    const res = await t.send('GET', '/api/currency');
    expect(await res.json()).toEqual({
      rules: 'easa',
      asOf: '2026-06-30',
      windowDays: 90,
      requiredLandings: 3,
      requiredNightLandings: 1,
      groups: [],
      instrument: null,
    });
  });

  test('EASA rules track each class on its own', async () => {
    // Two landings in the piston single and one in the turbine single.
    await t.send('POST', '/api/flights', flight(1, '2026-06-01', 1, 1));
    await t.send('POST', '/api/flights', flight(3, '2026-06-05', 1));
    // Multi-engine flying from last year no longer counts.
    await t.send('POST', '/api/flights', flight(2, '2025-09-01', 6));

    const res = await t.send('GET', '/api/currency?rules=easa');
    const body = (await res.json()) as Body;
    expect(body.groups).toEqual([
      {
        group: 'sep',
        landings: 2,
        nightLandings: 1,
        day: { current: false, validUntil: null },
        night: { current: false, validUntil: null },
      },
      {
        group: 'mep',
        landings: 0,
        nightLandings: 0,
        day: { current: false, validUntil: null },
        night: { current: false, validUntil: null },
      },
      {
        group: 'set',
        landings: 1,
        nightLandings: 0,
        day: { current: false, validUntil: null },
        night: { current: false, validUntil: null },
      },
    ]);
  });

  test('FAA rules count piston and turbine singles together', async () => {
    const res = await t.send('GET', '/api/currency?rules=faa');
    const body = (await res.json()) as Body;
    expect(body.rules).toBe('faa');
    expect(body.requiredNightLandings).toBe(3);
    expect(body.groups).toEqual([
      {
        group: 'asel',
        landings: 3,
        nightLandings: 1,
        // Current by day from the oldest of the three, flown on 1 June.
        day: { current: true, validUntil: '2026-08-30' },
        // One night landing is short of the three the FAA asks for.
        night: { current: false, validUntil: null },
      },
      {
        group: 'amel',
        landings: 0,
        nightLandings: 0,
        day: { current: false, validUntil: null },
        night: { current: false, validUntil: null },
      },
    ]);
    // No approaches or holds are logged yet.
    expect(body.instrument).toBeNull();
  });

  test('FAA rules add instrument currency from approaches and holds', async () => {
    await t.send('POST', '/api/aircraft', {
      registration: 'D-KTMG',
      type: 'SF25',
      class: 'tmg',
    });
    const instrument = (
      aircraftId: number,
      date: string,
      approaches: number,
      holds = 0,
    ) =>
      t.send('POST', '/api/flights', {
        ...flight(aircraftId, date, 1),
        instrumentMinutes: 45,
        approaches,
        holds,
      });
    await instrument(2, '2026-04-10', 4, 1);
    await instrument(1, '2026-05-20', 2);
    // The motor glider does not count towards it.
    await instrument(4, '2026-06-10', 4, 1);

    const faa = (await (
      await t.send('GET', '/api/currency?rules=faa')
    ).json()) as Body;
    expect(faa.instrument).toEqual({
      since: '2025-12-01',
      approaches: 6,
      holds: 1,
      requiredApproaches: 6,
      requiredHolds: 1,
      current: true,
      // The sixth approach and the hold were flown in April.
      validUntil: '2026-10-31',
      regainBy: '2027-04-30',
    });

    const easa = (await (
      await t.send('GET', '/api/currency?rules=easa')
    ).json()) as Body;
    expect(easa.instrument).toBeNull();
  });

  test('rejects an unknown ruleset', async () => {
    const res = await t.send('GET', '/api/currency?rules=caa');
    expect(res.status).toBe(400);
  });
});
