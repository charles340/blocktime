// Night for the logbook, from the position of the sun.
//
// EU rules (Regulation (EU) No 923/2012, SERA, which EASA licensing uses) and
// the FAA (14 CFR 1.1) both define night as the time between the end of
// evening civil twilight and the beginning of morning civil twilight, which
// is when the centre of the sun is more than 6 degrees below the horizon.
//
// For carrying passengers at night, 14 CFR 61.57(b) counts only landings
// made between one hour after sunset and one hour before sunrise. Sunrise
// and sunset are taken at the usual 0.833 degrees below the horizon, which
// allows for refraction and the radius of the sun.
//
// The sun's position comes from the NOAA solar calculator equations, which
// are good to well under a minute of time for these purposes.

import type { Ruleset } from './currency';

export type Position = { lat: number; lon: number };

const CIVIL_TWILIGHT = -6;
const SUNSET = -0.833;
const MINUTE_MS = 60_000;
const DAY_MINUTES = 24 * 60;

const rad = (deg: number) => (deg * Math.PI) / 180;
const deg = (rad: number) => (rad * 180) / Math.PI;

/** Height of the centre of the sun above the horizon, in degrees. */
export function sunAltitude(at: Date, { lat, lon }: Position): number {
  const julianDay = at.getTime() / 86_400_000 + 2440587.5;
  const t = (julianDay - 2451545) / 36525;

  const meanLong = (280.46646 + t * (36000.76983 + t * 0.0003032)) % 360;
  const meanAnomaly = 357.52911 + t * (35999.05029 - 0.0001537 * t);
  const eccentricity = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const centre =
    Math.sin(rad(meanAnomaly)) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
    Math.sin(rad(2 * meanAnomaly)) * (0.019993 - 0.000101 * t) +
    Math.sin(rad(3 * meanAnomaly)) * 0.000289;
  const omega = 125.04 - 1934.136 * t;
  const apparentLong =
    meanLong + centre - 0.00569 - 0.00478 * Math.sin(rad(omega));
  const meanObliquity =
    23 +
    (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
  const obliquity = meanObliquity + 0.00256 * Math.cos(rad(omega));
  const declination = deg(
    Math.asin(Math.sin(rad(obliquity)) * Math.sin(rad(apparentLong))),
  );

  const y = Math.tan(rad(obliquity / 2)) ** 2;
  const equationOfTime =
    4 *
    deg(
      y * Math.sin(2 * rad(meanLong)) -
        2 * eccentricity * Math.sin(rad(meanAnomaly)) +
        4 *
          eccentricity *
          y *
          Math.sin(rad(meanAnomaly)) *
          Math.cos(2 * rad(meanLong)) -
        0.5 * y * y * Math.sin(4 * rad(meanLong)) -
        1.25 * eccentricity * eccentricity * Math.sin(2 * rad(meanAnomaly)),
    );

  const utcMinutes =
    at.getUTCHours() * 60 + at.getUTCMinutes() + at.getUTCSeconds() / 60;
  const solarMinutes =
    (((utcMinutes + equationOfTime + 4 * lon) % DAY_MINUTES) + DAY_MINUTES) %
    DAY_MINUTES;
  const hourAngle = solarMinutes / 4 - 180;

  const cosZenith =
    Math.sin(rad(lat)) * Math.sin(rad(declination)) +
    Math.cos(rad(lat)) * Math.cos(rad(declination)) * Math.cos(rad(hourAngle));
  return 90 - deg(Math.acos(Math.min(1, Math.max(-1, cosZenith))));
}

/** The point a fraction of the way along the great circle from one to two. */
export function alongRoute(from: Position, to: Position, fraction: number) {
  const vector = ({ lat, lon }: Position) => [
    Math.cos(rad(lat)) * Math.cos(rad(lon)),
    Math.cos(rad(lat)) * Math.sin(rad(lon)),
    Math.sin(rad(lat)),
  ];
  const a = vector(from);
  const b = vector(to);
  const dot = Math.min(1, a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!);
  const angle = Math.acos(dot);
  if (angle < 1e-9) return { ...from };

  const wa = Math.sin((1 - fraction) * angle) / Math.sin(angle);
  const wb = Math.sin(fraction * angle) / Math.sin(angle);
  const [x, y, z] = [0, 1, 2].map((i) => wa * a[i]! + wb * b[i]!) as [
    number,
    number,
    number,
  ];
  return {
    lat: deg(Math.atan2(z, Math.hypot(x, y))),
    lon: deg(Math.atan2(y, x)),
  };
}

export type Route = {
  from: Position;
  to: Position;
  offBlock: Date;
  onBlock: Date;
};

/**
 * Minutes of the block time flown at night. The aircraft is taken to move
 * along the great circle at an even pace from off-block to on-block, and
 * each minute counts by the sun at its middle. Taxi time and any detour are
 * not known, so on a long flight near dusk or dawn the answer can be off by
 * a few minutes.
 */
export function nightMinutes({ from, to, offBlock, onBlock }: Route): number {
  const total = Math.round(
    (onBlock.getTime() - offBlock.getTime()) / MINUTE_MS,
  );
  let night = 0;
  for (let minute = 0; minute < total; minute++) {
    const fraction = (minute + 0.5) / total;
    const at = new Date(offBlock.getTime() + (minute + 0.5) * MINUTE_MS);
    if (sunAltitude(at, alongRoute(from, to, fraction)) < CIVIL_TWILIGHT) {
      night++;
    }
  }
  return night;
}

/** Minutes from `at` to the first minute, stepping by `step`, that fails. */
function minutesWhile(
  at: Date,
  step: 1 | -1,
  holds: (at: Date) => boolean,
): number {
  for (let minutes = 0; minutes <= DAY_MINUTES; minutes++) {
    if (!holds(new Date(at.getTime() + step * minutes * MINUTE_MS))) {
      return minutes;
    }
  }
  return Infinity;
}

/**
 * Whether a landing counts as a night landing. EASA logs a landing made at
 * night as one. For FAA passenger currency, the landing has to be at least
 * an hour after sunset and an hour before sunrise.
 */
export function isNightLanding(
  rules: Ruleset,
  at: Date,
  where: Position,
): boolean {
  if (rules === 'easa') return sunAltitude(at, where) < CIVIL_TWILIGHT;

  const sunDown = (when: Date) => sunAltitude(when, where) < SUNSET;
  if (!sunDown(at)) return false;
  return (
    minutesWhile(at, -1, sunDown) > 60 && minutesWhile(at, 1, sunDown) > 60
  );
}

export type SunTimes = {
  /** Morning civil twilight begins, and night ends. */
  civilDawn: Date | null;
  sunrise: Date | null;
  sunset: Date | null;
  /** Evening civil twilight ends, and night begins. */
  civilDusk: Date | null;
};

const HALF_DAY_MS = 12 * 60 * MINUTE_MS;
const SEARCH_STEP_MS = 10 * MINUTE_MS;

/**
 * When the sun passes `altitude` between two instants, going up or down,
 * rounded to the minute. Steps through in ten-minute pieces and halves the
 * piece the crossing is in down to a second.
 */
function crossing(
  from: number,
  to: number,
  where: Position,
  altitude: number,
  rising: boolean,
): Date | null {
  const above = (time: number) =>
    sunAltitude(new Date(time), where) >= altitude;
  for (let start = from; start < to; start += SEARCH_STEP_MS) {
    const end = Math.min(start + SEARCH_STEP_MS, to);
    if (above(start) === above(end) || above(end) !== rising) continue;
    let low = start;
    let high = end;
    while (high - low > 1000) {
      const middle = (low + high) / 2;
      if (above(middle) === rising) high = middle;
      else low = middle;
    }
    return new Date(Math.round(high / MINUTE_MS) * MINUTE_MS);
  }
  return null;
}

/**
 * Twilight, sunrise and sunset on a day at a place. The day runs from one
 * local solar midnight to the next, so for places far from Greenwich some
 * of the times fall on the UTC date before or after. A time is null when
 * the sun does not cross that height on the day, as near the poles.
 */
export function sunTimes(date: string, where: Position): SunTimes {
  // Solar noon is four minutes earlier for each degree of longitude east,
  // give or take the quarter of an hour the equation of time adds.
  const noon = Date.parse(`${date}T12:00:00Z`) - where.lon * 4 * MINUTE_MS;
  const morning = (altitude: number) =>
    crossing(noon - HALF_DAY_MS, noon, where, altitude, true);
  const evening = (altitude: number) =>
    crossing(noon, noon + HALF_DAY_MS, where, altitude, false);
  return {
    civilDawn: morning(CIVIL_TWILIGHT),
    sunrise: morning(SUNSET),
    sunset: evening(SUNSET),
    civilDusk: evening(CIVIL_TWILIGHT),
  };
}

/** The date at a place, by its solar time, for an instant. */
export function solarDate(at: Date, where: Position): string {
  return new Date(at.getTime() + where.lon * 4 * MINUTE_MS)
    .toISOString()
    .slice(0, 10);
}
