import { z } from 'zod';

// aviationweather.gov Data API. It needs no key, asks clients to identify
// themselves with a User-Agent, and answers 204 with an empty body when it
// has nothing for the requested station.
const BASE_URL = 'https://aviationweather.gov/api/data';
const USER_AGENT = 'pilot-logbook/0.1';
// Most answers arrive within a second, but the service was seen taking up to
// 13 seconds, so the limit is generous.
export const UPSTREAM_TIMEOUT_MS = 20_000;

// Fields that are missing from an observation are left out of the JSON, and
// some come back as either a number or a string (wind "VRB", visibility "6+").
const numberOrText = z.union([z.number(), z.string()]).nullish();

const Cloud = z.object({
  cover: z.string(),
  base: z.number().nullish(),
});

export const UpstreamMetar = z.object({
  icaoId: z.string(),
  name: z.string().nullish(),
  lat: z.number().nullish(),
  lon: z.number().nullish(),
  elev: z.number().nullish(),
  obsTime: z.number(),
  rawOb: z.string(),
  temp: z.number().nullish(),
  dewp: z.number().nullish(),
  wdir: numberOrText,
  wspd: z.number().nullish(),
  wgst: z.number().nullish(),
  visib: numberOrText,
  altim: z.number().nullish(),
  wxString: z.string().nullish(),
  clouds: z.array(Cloud).nullish(),
});

export const UpstreamTaf = z.object({
  icaoId: z.string(),
  name: z.string().nullish(),
  lat: z.number().nullish(),
  lon: z.number().nullish(),
  elev: z.number().nullish(),
  rawTAF: z.string(),
  issueTime: z.string(),
  validTimeFrom: z.number(),
  validTimeTo: z.number(),
  fcsts: z.array(
    z.object({
      timeFrom: z.number(),
      timeTo: z.number(),
      fcstChange: z.string().nullish(),
      probability: z.number().nullish(),
      wdir: numberOrText,
      wspd: z.number().nullish(),
      wgst: z.number().nullish(),
      visib: numberOrText,
      wxString: z.string().nullish(),
      clouds: z.array(Cloud).nullish(),
    }),
  ),
});

export type UpstreamMetar = z.infer<typeof UpstreamMetar>;
export type UpstreamTaf = z.infer<typeof UpstreamTaf>;

/** The weather source could not be reached or sent something unusable. */
export class UpstreamError extends Error {
  override name = 'UpstreamError';
}

export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

async function first<T>(
  fetcher: Fetcher,
  product: 'metar' | 'taf',
  icao: string,
  schema: z.ZodType<T>,
): Promise<T | null> {
  const url = `${BASE_URL}/${product}?ids=${icao}&format=json`;

  let res: Response;
  try {
    res = await fetcher(url, {
      headers: { 'user-agent': USER_AGENT },
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch (cause) {
    throw new UpstreamError('The weather service did not respond', { cause });
  }

  if (res.status === 204) return null;
  if (!res.ok) {
    throw new UpstreamError(`The weather service answered ${res.status}`);
  }

  let body: unknown;
  try {
    body = await res.json();
  } catch (cause) {
    throw new UpstreamError('The weather service sent invalid JSON', { cause });
  }

  // Reports come newest first.
  const parsed = z.array(schema).safeParse(body);
  if (!parsed.success) {
    throw new UpstreamError('The weather service sent an unexpected format', {
      cause: parsed.error,
    });
  }
  return parsed.data[0] ?? null;
}

export function fetchMetar(fetcher: Fetcher, icao: string) {
  return first(fetcher, 'metar', icao, UpstreamMetar);
}

export function fetchTaf(fetcher: Fetcher, icao: string) {
  return first(fetcher, 'taf', icao, UpstreamTaf);
}
