import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { OUTBOUND_PER_MINUTE } from '../app';
import { createTestApp, type TestApp } from '../testing';
import { createWeatherService } from '../weather/service';
import { fakeUpstream } from '../weather/testing';

let t: TestApp;
const upstream = fakeUpstream();

beforeAll(async () => {
  t = await createTestApp({
    weather: createWeatherService({ fetcher: upstream.fetcher }),
  });
});

afterAll(() => t.close());

describe('weather', () => {
  test('returns the decoded METAR for a station', async () => {
    const res = await t.send('GET', '/api/weather/lemd');
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      station: { icao: string };
      metar: { flightCategory: string; ceilingFt: number };
      taf: unknown;
    };
    expect(body.station.icao).toBe('LEMD');
    expect(body.metar).toMatchObject({
      flightCategory: 'LIFR',
      ceilingFt: 100,
    });
    expect(body.taf).toBeNull();
  });

  test('asks the source for the upper-cased code', () => {
    expect(upstream.calls).toContain(
      'https://aviationweather.gov/api/data/metar?ids=LEMD&format=json',
    );
  });

  test('returns 404 when the source has nothing', async () => {
    const res = await t.send('GET', '/api/weather/ZZZZ');
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'No weather reports for ZZZZ' });
  });

  test('rejects codes that are not four characters', async () => {
    expect((await t.send('GET', '/api/weather/BOS')).status).toBe(400);
    expect((await t.send('GET', '/api/weather/KBOS1')).status).toBe(400);
  });

  test('returns 502 when the source fails', async () => {
    upstream.fail(true);
    const res = await t.send('GET', '/api/weather/KBOS');
    upstream.fail(false);
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({
      error: 'The weather service answered 503',
    });
  });
});

test('each pilot gets a limited number of lookups a minute', async () => {
  const own = await createTestApp({
    weather: createWeatherService({ fetcher: upstream.fetcher }),
  });
  try {
    for (let i = 0; i < OUTBOUND_PER_MINUTE; i++) {
      expect((await own.send('GET', '/api/weather/lemd')).status).toBe(200);
    }
    const refused = await own.send('GET', '/api/weather/lemd');
    expect(refused.status).toBe(429);
    expect(Number(refused.headers.get('retry-after'))).toBeGreaterThan(0);
    // Night time goes out to the same service and shares the allowance.
    const night = await own.send(
      'GET',
      '/api/night?departure=LDZA&arrival=LDSP&offBlock=2026-12-12T15:30:00Z&onBlock=2026-12-12T16:40:00Z&rules=easa',
    );
    expect(night.status).toBe(429);
    // Other routes are not limited.
    expect((await own.send('GET', '/api/aircraft')).status).toBe(200);
  } finally {
    await own.close();
  }
});
