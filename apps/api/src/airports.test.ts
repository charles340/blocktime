import { describe, expect, test } from 'bun:test';
import { createAirportService } from './airports';
import type { Fetcher } from './outbound';
import { UpstreamError } from './weather/upstream';

const LDZA = {
  icaoId: 'LDZA',
  name: 'ZAGREB/FRANJO TUDMAN AIRPORT',
  lat: 45.7373,
  lon: 16.0635,
  elev: 103,
};

function source(answer: () => Response) {
  const urls: string[] = [];
  const fetcher: Fetcher = async (url) => {
    urls.push(url);
    return answer();
  };
  return { fetcher, urls };
}

describe('airport service', () => {
  test('finds an airport by code', async () => {
    const { fetcher, urls } = source(() => Response.json([LDZA]));
    const airports = createAirportService({ fetcher });

    expect(await airports.find('LDZA')).toEqual({
      code: 'LDZA',
      name: 'ZAGREB/FRANJO TUDMAN AIRPORT',
      lat: 45.7373,
      lon: 16.0635,
    });
    expect(urls).toEqual([
      'https://aviationweather.gov/api/data/airport?ids=LDZA&format=json',
    ]);
  });

  test('an unknown code is null', async () => {
    const { fetcher } = source(() => new Response(null, { status: 204 }));
    expect(await createAirportService({ fetcher }).find('S50')).toBeNull();
  });

  test('keeps a position for a day', async () => {
    let time = 0;
    const { fetcher, urls } = source(() => Response.json([LDZA]));
    const airports = createAirportService({ fetcher, now: () => time });

    await airports.find('LDZA');
    time = 23 * 60 * 60_000;
    await airports.find('LDZA');
    expect(urls).toHaveLength(1);

    time = 25 * 60 * 60_000;
    await airports.find('LDZA');
    expect(urls).toHaveLength(2);
  });

  test('asks again about an unknown code after an hour', async () => {
    let time = 0;
    const { fetcher, urls } = source(() => new Response(null, { status: 204 }));
    const airports = createAirportService({ fetcher, now: () => time });

    await airports.find('S50');
    time = 30 * 60_000;
    await airports.find('S50');
    expect(urls).toHaveLength(1);
    time = 61 * 60_000;
    await airports.find('S50');
    expect(urls).toHaveLength(2);
  });

  test('a failure is reported and not kept', async () => {
    let fail = true;
    const { fetcher, urls } = source(() =>
      fail ? new Response('busy', { status: 503 }) : Response.json([LDZA]),
    );
    const airports = createAirportService({ fetcher });

    await expect(airports.find('LDZA')).rejects.toBeInstanceOf(UpstreamError);
    fail = false;
    expect((await airports.find('LDZA'))?.code).toBe('LDZA');
    expect(urls).toHaveLength(2);
  });

  test('an answer in an unexpected shape is an error', async () => {
    const { fetcher } = source(() => Response.json({ error: 'nope' }));
    await expect(
      createAirportService({ fetcher }).find('LDZA'),
    ).rejects.toThrow('unexpected format');
  });
});
