import { describe, expect, test } from 'bun:test';
import { createWeatherService } from './service';
import { fakeUpstream } from './testing';
import { UpstreamError } from './upstream';

function setup() {
  const upstream = fakeUpstream();
  let time = Date.parse('2026-12-05T19:10:00Z');
  const service = createWeatherService({
    fetcher: upstream.fetcher,
    ttlMs: 60_000,
    now: () => time,
  });
  return {
    upstream,
    service,
    advance(ms: number) {
      time += ms;
    },
  };
}

describe('weather service', () => {
  test('combines the METAR with station details', async () => {
    const { service } = setup();
    const report = await service.get('KBOS');
    expect(report?.station).toEqual({
      icao: 'KBOS',
      name: 'Boston/Logan Intl, MA, US',
      latitude: 42.3606,
      longitude: -71.0097,
      elevationM: 4,
    });
    expect(report?.metar?.flightCategory).toBe('VFR');
    expect(report?.taf).toBeNull();
    expect(report?.fetchedAt).toBe('2026-12-05T19:10:00.000Z');
  });

  test('serves a station that has a TAF but no METAR', async () => {
    const { service } = setup();
    const report = await service.get('LDZA');
    expect(report?.metar).toBeNull();
    expect(report?.taf?.periods).toHaveLength(3);
    expect(report?.station.name).toBe('Zagreb/Tuđman Intl');
  });

  test('returns null for a station with no reports', async () => {
    const { service } = setup();
    expect(await service.get('ZZZZ')).toBeNull();
  });

  test('asks the source once per station until the entry expires', async () => {
    const { service, upstream, advance } = setup();

    await Promise.all([service.get('KBOS'), service.get('KBOS')]);
    await service.get('KBOS');
    expect(upstream.calls).toHaveLength(2); // one METAR and one TAF request

    advance(59_000);
    await service.get('KBOS');
    expect(upstream.calls).toHaveLength(2);

    advance(2_000);
    await service.get('KBOS');
    expect(upstream.calls).toHaveLength(4);
  });

  test('does not cache a failed lookup', async () => {
    const { service, upstream } = setup();

    upstream.fail(true);
    expect(service.get('KBOS')).rejects.toBeInstanceOf(UpstreamError);
    // Let the rejection handler that clears the entry run.
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));

    upstream.fail(false);
    const report = await service.get('KBOS');
    expect(report?.metar?.raw).toStartWith('METAR KBOS');
  });

  test('rejects a response in an unexpected format', async () => {
    const service = createWeatherService({
      fetcher: async () => Response.json({ error: 'nope' }),
    });
    expect(service.get('KBOS')).rejects.toBeInstanceOf(UpstreamError);
  });
});
