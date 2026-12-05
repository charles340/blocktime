import {
  ceilingFt,
  flightCategory,
  type CloudLayer,
  type FlightCategory,
} from './category';
import type { UpstreamMetar, UpstreamTaf } from './upstream';

export type Wind = {
  directionDeg: number | null;
  /** True for a variable direction, reported as VRB. */
  variable: boolean;
  speedKt: number | null;
  gustKt: number | null;
};

export type Visibility = {
  /** Statute miles. */
  sm: number;
  /** True when the report gives a lower bound, as in "10+". */
  orMore: boolean;
};

export type Conditions = {
  wind: Wind;
  visibility: Visibility | null;
  /** Present weather codes, e.g. "-RA BR". */
  weather: string | null;
  clouds: CloudLayer[];
  ceilingFt: number | null;
  flightCategory: FlightCategory | null;
};

export type Metar = Conditions & {
  raw: string;
  observedAt: string;
  temperatureC: number | null;
  dewpointC: number | null;
  altimeterHpa: number | null;
};

const TAF_CHANGES = ['FM', 'BECMG', 'TEMPO', 'PROB'] as const;
export type TafChange = (typeof TAF_CHANGES)[number];

export type TafPeriod = Conditions & {
  from: string;
  to: string;
  /** Null for the opening forecast. */
  change: TafChange | null;
  probability: number | null;
};

export type Taf = {
  raw: string;
  issuedAt: string;
  validFrom: string;
  validTo: string;
  periods: TafPeriod[];
};

export type Station = {
  icao: string;
  name: string | null;
  latitude: number | null;
  longitude: number | null;
  elevationM: number | null;
};

export type WeatherReport = {
  station: Station;
  metar: Metar | null;
  taf: Taf | null;
  fetchedAt: string;
};

const fromEpoch = (seconds: number) => new Date(seconds * 1000).toISOString();

type RawConditions = Pick<
  UpstreamMetar,
  'wdir' | 'wspd' | 'wgst' | 'visib' | 'wxString' | 'clouds'
>;

export function parseVisibility(
  value: RawConditions['visib'],
): Visibility | null {
  if (typeof value === 'number') return { sm: value, orMore: false };
  if (typeof value !== 'string') return null;
  const text = value.trim();
  const sm = Number.parseFloat(text);
  if (Number.isNaN(sm)) return null;
  return { sm, orMore: text.endsWith('+') };
}

function toConditions(raw: RawConditions): Conditions {
  const clouds = (raw.clouds ?? []).map((layer) => ({
    cover: layer.cover,
    baseFt: layer.base ?? null,
  }));
  const visibility = parseVisibility(raw.visib);
  const ceiling = ceilingFt(clouds);

  return {
    wind: {
      directionDeg: typeof raw.wdir === 'number' ? raw.wdir : null,
      variable: raw.wdir === 'VRB',
      speedKt: raw.wspd ?? null,
      gustKt: raw.wgst ?? null,
    },
    visibility,
    weather: raw.wxString || null,
    clouds,
    ceilingFt: ceiling,
    // A TEMPO or PROB group lists only what changes, so one that mentions
    // neither visibility nor a ceiling says nothing about the category.
    flightCategory:
      visibility === null && ceiling === null
        ? null
        : flightCategory(ceiling, visibility?.sm ?? null),
  };
}

export function toMetar(raw: UpstreamMetar): Metar {
  return {
    raw: raw.rawOb,
    observedAt: fromEpoch(raw.obsTime),
    ...toConditions(raw),
    temperatureC: raw.temp ?? null,
    dewpointC: raw.dewp ?? null,
    altimeterHpa: raw.altim ?? null,
  };
}

export function toTaf(raw: UpstreamTaf): Taf {
  return {
    raw: raw.rawTAF,
    issuedAt: new Date(raw.issueTime).toISOString(),
    validFrom: fromEpoch(raw.validTimeFrom),
    validTo: fromEpoch(raw.validTimeTo),
    periods: raw.fcsts.map((period) => ({
      from: fromEpoch(period.timeFrom),
      to: fromEpoch(period.timeTo),
      change:
        TAF_CHANGES.find((change) => change === period.fcstChange) ?? null,
      probability: period.probability ?? null,
      ...toConditions(period),
    })),
  };
}

export function toStation(
  icao: string,
  source: UpstreamMetar | UpstreamTaf | null,
): Station {
  return {
    icao,
    name: source?.name ?? null,
    latitude: source?.lat ?? null,
    longitude: source?.lon ?? null,
    elevationM: source?.elev ?? null,
  };
}
