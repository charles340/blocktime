import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { createTestApp, type TestApp } from '../testing';

let t: TestApp;

const flight = {
  aircraftId: 1,
  departure: 'ldza',
  arrival: 'LDSP',
  offBlock: '2026-05-01T08:00:00Z',
  onBlock: '2026-05-01T09:10:00Z',
  pilotFunction: 'pic',
  picName: 'Self',
  landingsDay: 1,
};

type FlightBody = {
  id: number;
  departure: string;
  totalMinutes: number;
  offBlock: string;
  nightMinutes: number;
  aircraft: { registration: string };
};

type ErrorBody = { issues: { path: string; message: string }[] };

beforeAll(async () => {
  t = await createTestApp();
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

describe('flights', () => {
  test('logs a flight and derives the block time', async () => {
    const res = await t.send('POST', '/api/flights', flight);
    expect(res.status).toBe(201);
    const body = (await res.json()) as FlightBody;
    expect(body).toMatchObject({
      id: 1,
      departure: 'LDZA',
      arrival: 'LDSP',
      offBlock: '2026-05-01T08:00:00.000Z',
      totalMinutes: 70,
      nightMinutes: 0,
      landingsDay: 1,
      landingsNight: 0,
      remarks: '',
      aircraft: { id: 1, registration: '9A-DAB', type: 'C172', class: 'sep' },
    });
  });

  test('accepts block times with a UTC offset', async () => {
    const res = await t.send('POST', '/api/flights', {
      ...flight,
      aircraftId: 2,
      offBlock: '2026-06-10T20:30:00+02:00',
      onBlock: '2026-06-10T22:00:00+02:00',
      nightMinutes: 45,
      landingsDay: 0,
      landingsNight: 1,
    });
    expect(res.status).toBe(201);
    const body = (await res.json()) as FlightBody;
    expect(body.offBlock).toBe('2026-06-10T18:30:00.000Z');
    expect(body.totalMinutes).toBe(90);
  });

  test('accepts FAA identifiers and rejects malformed codes', async () => {
    const ok = await t.send('POST', '/api/flights', {
      ...flight,
      departure: 's50',
      arrival: '1G4',
    });
    expect(ok.status).toBe(201);
    const body = (await ok.json()) as FlightBody & { arrival: string };
    expect([body.departure, body.arrival]).toEqual(['S50', '1G4']);
    await t.send('DELETE', `/api/flights/${body.id}`);

    for (const departure of ['ZA', 'LDZAA', 'LD-A']) {
      const bad = await t.send('POST', '/api/flights', {
        ...flight,
        departure,
      });
      expect(bad.status).toBe(400);
    }
  });

  test('rejects on-block before off-block', async () => {
    const res = await t.send('POST', '/api/flights', {
      ...flight,
      onBlock: '2026-05-01T07:00:00Z',
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as ErrorBody;
    expect(body.issues).toEqual([
      { path: 'onBlock', message: 'On-block must be after off-block' },
    ]);
  });

  test('rejects night time longer than the block time', async () => {
    const res = await t.send('POST', '/api/flights', {
      ...flight,
      nightMinutes: 71,
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as ErrorBody;
    expect(body.issues.map((issue) => issue.path)).toEqual(['nightMinutes']);
  });

  test('stores IFR, instrument and cross-country time separately', async () => {
    const res = await t.send('POST', '/api/flights', {
      ...flight,
      ifrMinutes: 70,
      instrumentMinutes: 20,
      crossCountryMinutes: 70,
    });
    expect(res.status).toBe(201);
    const body = (await res.json()) as FlightBody;
    expect(body).toMatchObject({
      ifrMinutes: 70,
      instrumentMinutes: 20,
      crossCountryMinutes: 70,
    });
    await t.send('DELETE', `/api/flights/${body.id}`);

    const tooLong = await t.send('POST', '/api/flights', {
      ...flight,
      instrumentMinutes: 71,
      crossCountryMinutes: 500,
    });
    expect(tooLong.status).toBe(400);
    const error = (await tooLong.json()) as ErrorBody;
    expect(error.issues.map((issue) => issue.path)).toEqual([
      'instrumentMinutes',
      'crossCountryMinutes',
    ]);
  });

  test('stores approaches and holds, which default to none', async () => {
    const plain = await t.send('POST', '/api/flights', flight);
    const plainBody = (await plain.json()) as FlightBody;
    expect(plainBody).toMatchObject({ approaches: 0, holds: 0 });
    await t.send('DELETE', `/api/flights/${plainBody.id}`);

    const res = await t.send('POST', '/api/flights', {
      ...flight,
      instrumentMinutes: 40,
      approaches: 2,
      holds: 1,
    });
    expect(res.status).toBe(201);
    const body = (await res.json()) as FlightBody;
    expect(body).toMatchObject({ approaches: 2, holds: 1 });
    await t.send('DELETE', `/api/flights/${body.id}`);

    const wrong = await t.send('POST', '/api/flights', {
      ...flight,
      approaches: -1,
      holds: 100,
    });
    expect(wrong.status).toBe(400);
    const error = (await wrong.json()) as ErrorBody;
    expect(error.issues.map((issue) => issue.path)).toEqual([
      'approaches',
      'holds',
    ]);
  });

  test('rejects a block time over 24 hours', async () => {
    const res = await t.send('POST', '/api/flights', {
      ...flight,
      onBlock: '2026-05-03T09:10:00Z',
    });
    expect(res.status).toBe(400);
  });

  test('rejects an unknown aircraft', async () => {
    const res = await t.send('POST', '/api/flights', {
      ...flight,
      aircraftId: 99,
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as ErrorBody;
    expect(body.issues[0]?.path).toBe('aircraftId');
  });

  test('lists flights with the most recent first', async () => {
    const res = await t.send('GET', '/api/flights');
    const body = (await res.json()) as FlightBody[];
    expect(body.map((f) => f.id)).toEqual([2, 1]);
  });

  test('filters by date range and aircraft', async () => {
    const may = await t.send(
      'GET',
      '/api/flights?from=2026-05-01&to=2026-05-01',
    );
    expect(((await may.json()) as FlightBody[]).map((f) => f.id)).toEqual([1]);

    const twin = await t.send('GET', '/api/flights?aircraftId=2');
    expect(((await twin.json()) as FlightBody[]).map((f) => f.id)).toEqual([2]);

    const bad = await t.send('GET', '/api/flights?from=May');
    expect(bad.status).toBe(400);
  });

  test('finds text in the airports, aircraft, PIC name and remarks', async () => {
    const ids: number[] = [];
    for (const [day, extra] of [
      [
        '07',
        { departure: 'LOWW', picName: 'J. Marsh', remarks: 'Gusts 50% over' },
      ],
      ['08', { arrival: 'LOWW', remarks: 'Long run_up' }],
    ] as const) {
      const res = await t.send('POST', '/api/flights', {
        ...flight,
        offBlock: `2026-07-${day}T08:00:00Z`,
        onBlock: `2026-07-${day}T09:00:00Z`,
        ...extra,
      });
      ids.push(((await res.json()) as FlightBody).id);
    }
    const [marsh, runUp] = ids as [number, number];
    const find = async (q: string) => {
      const res = await t.send(
        'GET',
        `/api/flights?q=${encodeURIComponent(q)}`,
      );
      return ((await res.json()) as FlightBody[]).map((f) => f.id);
    };

    expect(await find('loww')).toEqual([runUp, marsh]);
    expect(await find(' marsh ')).toEqual([marsh]);
    expect(await find('dmb')).toEqual([2]);
    expect(await find('da42')).toEqual([2]);
    // % and _ are matched as written, not as wildcards.
    expect(await find('%')).toEqual([marsh]);
    expect(await find('n_u')).toEqual([runUp]);
    expect(await find('')).toHaveLength(4);

    for (const id of ids) await t.send('DELETE', `/api/flights/${id}`);
  });

  test('updates a flight and recomputes the block time', async () => {
    const res = await t.send('PUT', '/api/flights/1', {
      ...flight,
      onBlock: '2026-05-01T09:30:00Z',
      remarks: 'Extended to hold for traffic',
    });
    expect(res.status).toBe(200);
    expect(((await res.json()) as FlightBody).totalMinutes).toBe(90);
  });

  test('returns 404 for a missing flight', async () => {
    expect((await t.send('GET', '/api/flights/999')).status).toBe(404);
    expect((await t.send('PUT', '/api/flights/999', flight)).status).toBe(404);
    expect((await t.send('DELETE', '/api/flights/999')).status).toBe(404);
  });

  test('deletes a flight', async () => {
    expect((await t.send('DELETE', '/api/flights/2')).status).toBe(204);
    expect((await t.send('GET', '/api/flights/2')).status).toBe(404);
  });
});
