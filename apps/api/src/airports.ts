import { z } from 'zod';
import type { Position } from './logbook/night';
import { USER_AGENT, type Fetcher } from './outbound';
import {
  BASE_URL,
  UPSTREAM_TIMEOUT_MS,
  UpstreamError,
} from './weather/upstream';

// Airports do not move, so a position is kept for a day. A code the source
// does not know is asked again after an hour, in case it was a gap there.
const FOUND_TTL_MS = 24 * 60 * 60_000;
const MISSING_TTL_MS = 60 * 60_000;
const MAX_ENTRIES = 1000;

const UpstreamAirport = z.object({
  icaoId: z.string().nullish(),
  name: z.string().nullish(),
  lat: z.number(),
  lon: z.number(),
});

export type Airport = Position & { code: string; name: string | null };

export type AirportService = {
  /** Where an airport is, or null when the source does not know the code. */
  find(code: string): Promise<Airport | null>;
};

type Options = {
  fetcher?: Fetcher;
  now?: () => number;
};

async function lookUp(fetcher: Fetcher, code: string): Promise<Airport | null> {
  let res: Response;
  try {
    res = await fetcher(`${BASE_URL}/airport?ids=${code}&format=json`, {
      headers: { 'user-agent': USER_AGENT },
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch (cause) {
    throw new UpstreamError('The airport data service did not respond', {
      cause,
    });
  }
  if (res.status === 204) return null;
  if (!res.ok) {
    throw new UpstreamError(`The airport data service answered ${res.status}`);
  }

  const parsed = z
    .array(UpstreamAirport)
    .safeParse(await res.json().catch(() => undefined));
  if (!parsed.success) {
    throw new UpstreamError(
      'The airport data service sent an unexpected format',
      { cause: parsed.error },
    );
  }
  const airport =
    parsed.data.find((entry) => entry.icaoId === code) ?? parsed.data[0];
  if (!airport) return null;
  return {
    code,
    name: airport.name?.trim() || null,
    lat: airport.lat,
    lon: airport.lon,
  };
}

export function createAirportService({
  fetcher = fetch,
  now = Date.now,
}: Options = {}): AirportService {
  const cache = new Map<string, { expires: number; airport: Airport | null }>();

  return {
    async find(code) {
      const cached = cache.get(code);
      if (cached && cached.expires > now()) return cached.airport;

      // A failure is not cached, so the next request tries again.
      const airport = await lookUp(fetcher, code);
      if (cache.size >= MAX_ENTRIES) {
        cache.delete(cache.keys().next().value!);
      }
      cache.set(code, {
        airport,
        expires: now() + (airport ? FOUND_TTL_MS : MISSING_TTL_MS),
      });
      return airport;
    },
  };
}
