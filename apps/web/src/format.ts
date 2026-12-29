import type { Aircraft, Currency, Flight, Metar } from './api/client';
import type { Ruleset } from './rules';

/**
 * A flight time for display: hours and minutes in an EASA logbook, hours
 * and tenths in an FAA one.
 */
export function formatDuration(minutes: number, rules: Ruleset) {
  if (rules === 'faa') {
    // Whole tenths first, so 9 minutes is 0.2 and not the 0.1 that
    // (0.15).toFixed(1) gives.
    const tenths = Math.round(minutes / 6);
    return `${Math.floor(tenths / 10)}.${tenths % 10}`;
  }
  const hours = Math.floor(minutes / 60);
  return `${hours}:${String(minutes % 60).padStart(2, '0')}`;
}

const HOURS_AND_MINUTES = /^(\d{1,3}):([0-5]\d)$/;
const DECIMAL_HOURS = /^(\d{1,3})(?:[.,](\d{1,2}))?$/;

/**
 * Reads a typed flight time as minutes. Accepts "1:30", "1.5" and "1,5";
 * a number on its own is hours. Empty input is zero and anything else is
 * null.
 */
export function parseDuration(text: string) {
  const value = text.trim();
  if (value === '') return 0;

  const clock = HOURS_AND_MINUTES.exec(value);
  if (clock) return Number(clock[1]) * 60 + Number(clock[2]);

  const decimal = DECIMAL_HOURS.exec(value);
  if (decimal) {
    const hours = Number(`${decimal[1]}.${decimal[2] ?? '0'}`);
    return Math.round(hours * 60);
  }

  return null;
}

// Tenths of an hour are six minutes apart, so a time written in tenths can
// be up to three minutes longer than the minutes it stands for.
const TENTH_SLACK_MINUTES = 3;

/**
 * A part of a flight, such as night time, held to the block time. Entered
 * in tenths, the whole of a 70 minute flight reads 1.2 hours, which is 72
 * minutes; that becomes 70. Anything further over is left for the server
 * to refuse.
 */
export function fitToBlock(minutes: number, blockMinutes: number) {
  const over = minutes - blockMinutes;
  return over > 0 && over <= TENTH_SLACK_MINUTES ? blockMinutes : minutes;
}

/** How each authority's logbook names the pilot's role on a flight. */
export const FUNCTION_LABELS: Record<
  Ruleset,
  Record<Flight['pilotFunction'], string>
> = {
  easa: {
    pic: 'PIC',
    copilot: 'Co-pilot',
    dual: 'Dual',
    instructor: 'Instructor',
  },
  faa: {
    pic: 'PIC',
    copilot: 'SIC',
    dual: 'Dual received',
    instructor: 'Dual given',
  },
};

export const CLASS_LABELS: Record<Aircraft['class'], string> = {
  sep: 'SEP',
  mep: 'MEP',
  set: 'SET',
  tmg: 'TMG',
};

export const CLASS_NAMES: Record<Aircraft['class'], string> = {
  sep: 'Single-engine piston',
  mep: 'Multi-engine piston',
  set: 'Single-engine turbine',
  tmg: 'Touring motor glider',
};

type CurrencyGroup = Currency['groups'][number]['group'];

/** EASA groups by class rating. The FAA groups by category and class. */
export const GROUP_NAMES: Record<CurrencyGroup, string> = {
  ...CLASS_NAMES,
  asel: 'Airplane single-engine land',
  amel: 'Airplane multi-engine land',
  glider: 'Glider',
};

const INHG_PER_HPA = 0.0295299830714;

export function formatPressure(hpa: number, rules: Ruleset) {
  return rules === 'faa'
    ? `${(hpa * INHG_PER_HPA).toFixed(2)} inHg`
    : `${Math.round(hpa)} hPa`;
}

const METRES_PER_SM = 1609.344;

/**
 * Visibility arrives in statute miles whatever the station reported. Under
 * EASA rules it is shown the way a European METAR gives it: metres up to
 * 5 km, then kilometres, with 10 km or more as the top value.
 */
export function formatVisibility(
  visibility: NonNullable<Metar['visibility']>,
  rules: Ruleset,
) {
  const { sm, orMore } = visibility;
  if (rules === 'faa') return orMore ? `${sm}+ SM` : `${sm} SM`;

  const metres = sm * METRES_PER_SM;
  if (orMore && metres >= 9000) return '10 km or more';
  if (metres < 5000) return `${Math.round(metres / 100) * 100} m`;
  return `${Math.round(metres / 1000)} km`;
}

/** The UTC calendar date of an ISO timestamp, as 2026-05-01. */
export function formatUtcDate(iso: string) {
  return new Date(iso).toISOString().slice(0, 10);
}

/** The UTC time of day of an ISO timestamp, as 09:30. */
export function formatUtcTime(iso: string) {
  return new Date(iso).toISOString().slice(11, 16);
}

/** Wind the way it is read out from a METAR, such as 270° 12 kt, gusting 25. */
export function formatWind(wind: Metar['wind']) {
  const { directionDeg, variable, speedKt, gustKt } = wind;
  if (speedKt === null) return 'Wind not reported';
  if (speedKt === 0) return 'Calm';

  const direction =
    variable || directionDeg === null
      ? 'Variable'
      : `${String(directionDeg).padStart(3, '0')}°`;
  const gust = gustKt === null ? '' : `, gusting ${gustKt}`;
  return `${direction} ${speedKt} kt${gust}`;
}

/** Height of the lowest broken or overcast layer, if there is one. */
export function formatCeiling(ceilingFt: number | null) {
  return ceilingFt === null ? 'No ceiling' : `Ceiling ${ceilingFt} ft`;
}

const COVER_NAMES: Record<string, string> = {
  FEW: 'Few',
  SCT: 'Scattered',
  BKN: 'Broken',
  OVC: 'Overcast',
  OVX: 'Sky obscured',
  NSC: 'No significant cloud',
  NCD: 'No cloud detected',
  SKC: 'Sky clear',
  CLR: 'Clear below 12,000 ft',
  CAVOK: 'Cloud and visibility OK',
};

/** Day and time of a forecast boundary, as "12 Dec 09:00". */
export function formatUtcDayTime(iso: string) {
  const day = new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
  return `${day} ${formatUtcTime(iso)}`;
}

export function formatClouds(clouds: Metar['clouds']) {
  if (clouds.length === 0) return 'None reported';
  return clouds
    .map((layer) => {
      const name = COVER_NAMES[layer.cover] ?? layer.cover;
      return layer.baseFt === null ? name : `${name} ${layer.baseFt} ft`;
    })
    .join(', ');
}
