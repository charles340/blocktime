import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import type { Airport, AirportService } from '../airports';
import { createTestApp, type TestApp } from '../testing';
import { UpstreamError } from '../weather/upstream';

const AIRPORTS: Record<string, Airport> = {
  LDZA: { code: 'LDZA', name: 'ZAGREB', lat: 45.7373, lon: 16.0635 },
  LDSP: { code: 'LDSP', name: 'SPLIT', lat: 43.5383, lon: 16.2982 },
  KBOS: { code: 'KBOS', name: 'BOSTON', lat: 42.3656, lon: -71.0096 },
};

const airports: AirportService = {
  async find(code) {
    if (code === 'FAIL')
      throw new UpstreamError('The airport data service answered 503');
    return AIRPORTS[code] ?? null;
  },
};

let t: TestApp;

beforeAll(async () => {
  t = await createTestApp({ airports });
});

afterAll(() => t.close());

function night(query: Record<string, string>) {
  return t.send('GET', `/api/night?${new URLSearchParams(query)}`);
}

describe('GET /api/night', () => {
  test('a flight after dark is all night, with a night landing', async () => {
    const res = await night({
      departure: 'LDZA',
      arrival: 'LDSP',
      offBlock: '2026-12-21T23:00:00Z',
      onBlock: '2026-12-22T00:10:00Z',
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      nightMinutes: 70,
      landingAtNight: true,
    });
  });

  test('a midday flight has no night', async () => {
    const res = await night({
      departure: 'ldza',
      arrival: 'ldsp',
      offBlock: '2026-06-21T10:00:00Z',
      onBlock: '2026-06-21T11:00:00Z',
    });
    expect(await res.json()).toEqual({
      nightMinutes: 0,
      landingAtNight: false,
    });
  });

  test('the ruleset decides about a landing soon after dusk', async () => {
    // Boston, 22 June UTC: sunset about 00:25, civil dusk about 00:59.
    const flight = {
      departure: 'KBOS',
      arrival: 'KBOS',
      offBlock: '2026-06-22T00:45:00Z',
      onBlock: '2026-06-22T01:15:00Z',
    };
    const easa = await (await night({ ...flight, rules: 'easa' })).json();
    const faa = await (await night({ ...flight, rules: 'faa' })).json();
    expect(easa).toMatchObject({ landingAtNight: true });
    expect(faa).toMatchObject({ landingAtNight: false });
  });

  test('an airport without a known position is a 404', async () => {
    const res = await night({
      departure: 'LDZA',
      arrival: 'S50',
      offBlock: '2026-06-21T10:00:00Z',
      onBlock: '2026-06-21T11:00:00Z',
    });
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({
      error: 'The position of S50 is not known',
    });
  });

  test('a failing source is a 502', async () => {
    const errors = console.error;
    console.error = () => {};
    try {
      const res = await night({
        departure: 'FAIL',
        arrival: 'LDSP',
        offBlock: '2026-06-21T10:00:00Z',
        onBlock: '2026-06-21T11:00:00Z',
      });
      expect(res.status).toBe(502);
    } finally {
      console.error = errors;
    }
  });

  test('block times out of order are a 400', async () => {
    const res = await night({
      departure: 'LDZA',
      arrival: 'LDSP',
      offBlock: '2026-06-21T11:00:00Z',
      onBlock: '2026-06-21T10:00:00Z',
    });
    expect(res.status).toBe(400);
  });
});
