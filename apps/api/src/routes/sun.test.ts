import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import type { Airport, AirportService } from '../airports';
import { createTestApp, type TestApp } from '../testing';
import { UpstreamError } from '../weather/upstream';

const AIRPORTS: Record<string, Airport> = {
  EGLL: { code: 'EGLL', name: 'HEATHROW', lat: 51.4706, lon: -0.4619 },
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
  // 02:00 UTC on 22 June is still the evening of the 21st in Boston.
  t = await createTestApp({
    airports,
    now: () => new Date('2026-06-22T02:00:00Z'),
  });
});

afterAll(() => t.close());

type SunBody = {
  station: string;
  date: string;
  civilDawn: string | null;
  sunrise: string | null;
  sunset: string | null;
  civilDusk: string | null;
};

const sun = (query: string) => t.send('GET', `/api/sun?${query}`);

describe('GET /api/sun', () => {
  test('gives the times for a date in UTC', async () => {
    const res = await sun('station=egll&date=2026-12-21');
    expect(res.status).toBe(200);
    const body = (await res.json()) as SunBody;
    expect(body.station).toBe('EGLL');
    expect(body.date).toBe('2026-12-21');
    for (const field of ['civilDawn', 'sunrise', 'sunset', 'civilDusk']) {
      expect(body[field as keyof SunBody]).toMatch(
        /^2026-12-21T\d\d:\d\d:00\.000Z$/,
      );
    }
    expect(body.sunrise! < body.sunset!).toBe(true);
  });

  test('without a date, takes today at the station', async () => {
    const boston = (await (await sun('station=KBOS')).json()) as SunBody;
    expect(boston.date).toBe('2026-06-21');
    expect(boston.sunset).toStartWith('2026-06-22T00:');

    const london = (await (await sun('station=EGLL')).json()) as SunBody;
    expect(london.date).toBe('2026-06-22');
  });

  test('an unknown station is a 404 and a failed lookup a 502', async () => {
    expect((await sun('station=ZZZZ')).status).toBe(404);
    expect((await sun('station=FAIL')).status).toBe(502);
    expect((await sun('station=EGLL&date=21.12.2026')).status).toBe(400);
  });
});
