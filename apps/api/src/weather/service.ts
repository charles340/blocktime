import { toMetar, toStation, toTaf, type WeatherReport } from './report';
import { fetchMetar, fetchTaf, type Fetcher } from './upstream';

// METARs are issued every 30 or 60 minutes, so two minutes of staleness costs
// nothing and keeps a page of airports from hitting the source on each render.
const DEFAULT_TTL_MS = 2 * 60_000;
const MAX_ENTRIES = 200;

export type WeatherService = {
  /** Latest reports for a station, or null when the source has none. */
  get(icao: string): Promise<WeatherReport | null>;
};

type Options = {
  fetcher?: Fetcher;
  ttlMs?: number;
  now?: () => number;
};

type Entry = {
  expires: number;
  report: Promise<WeatherReport | null>;
};

export function createWeatherService({
  fetcher = fetch,
  ttlMs = DEFAULT_TTL_MS,
  now = Date.now,
}: Options = {}): WeatherService {
  const cache = new Map<string, Entry>();

  async function load(icao: string): Promise<WeatherReport | null> {
    const [metar, taf] = await Promise.all([
      fetchMetar(fetcher, icao),
      fetchTaf(fetcher, icao),
    ]);
    if (!metar && !taf) return null;
    return {
      station: toStation(icao, metar ?? taf),
      metar: metar ? toMetar(metar) : null,
      taf: taf ? toTaf(taf) : null,
      fetchedAt: new Date(now()).toISOString(),
    };
  }

  function makeRoom(time: number) {
    if (cache.size < MAX_ENTRIES) return;
    for (const [icao, entry] of cache) {
      if (entry.expires <= time) cache.delete(icao);
    }
    // Maps iterate in insertion order, so the first key is the oldest.
    for (const icao of cache.keys()) {
      if (cache.size < MAX_ENTRIES) break;
      cache.delete(icao);
    }
  }

  return {
    get(icao) {
      const time = now();
      const hit = cache.get(icao);
      if (hit && hit.expires > time) return hit.report;

      makeRoom(time);

      // The promise is cached, so requests that arrive while a lookup is in
      // flight share it.
      const report = load(icao);
      cache.set(icao, { expires: time + ttlMs, report });
      report.catch(() => {
        // A failed lookup is dropped so the next request tries again.
        if (cache.get(icao)?.report === report) cache.delete(icao);
      });
      return report;
    },
  };
}
