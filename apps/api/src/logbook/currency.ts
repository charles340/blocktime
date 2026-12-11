// Recent experience needed to carry passengers. Both authorities look at the
// preceding 90 days and count landings in the same kind of aircraft, but they
// differ on night flying and on what "the same kind" means.
//
// EASA, FCL.060(b): three take-offs and landings in the same type or class.
// At night, one of them must have been at night. That night rule does not
// apply to instrument rating holders, which this logbook does not track.
//
// FAA, 14 CFR 61.57(a) and (b): three take-offs and landings in the same
// category and class. At night, three take-offs and landings to a full stop
// between one hour after sunset and one hour before sunrise. The logbook has
// a single night landing count, so under FAA rules it should hold only
// landings that meet that definition. The full-stop requirement for tailwheel
// aircraft in 61.57(a) is not modelled.

import type { Aircraft } from '../db/schema';

export const WINDOW_DAYS = 90;

export const RULESETS = ['easa', 'faa'] as const;
export type Ruleset = (typeof RULESETS)[number];

type Rules = {
  /** Landings needed inside the window to carry passengers. */
  landings: number;
  /** Night landings needed inside the window to carry them at night. */
  nightLandings: number;
};

export const RULES: Record<Ruleset, Rules> = {
  easa: { landings: 3, nightLandings: 1 },
  faa: { landings: 3, nightLandings: 3 },
};

/** EASA class ratings, then FAA category and class. */
export const CURRENCY_GROUPS = [
  'sep',
  'mep',
  'set',
  'tmg',
  'asel',
  'amel',
  'glider',
] as const;
export type CurrencyGroup = (typeof CURRENCY_GROUPS)[number];

// The FAA does not separate piston from turbine singles, and it certificates
// touring motor gliders as gliders. Seaplane classes are not modelled.
const FAA_GROUPS: Record<Aircraft['class'], CurrencyGroup> = {
  sep: 'asel',
  set: 'asel',
  mep: 'amel',
  tmg: 'glider',
};

/** The set of aircraft within which landings count towards each other. */
export function currencyGroup(
  ruleset: Ruleset,
  aircraftClass: Aircraft['class'],
): CurrencyGroup {
  return ruleset === 'faa' ? FAA_GROUPS[aircraftClass] : aircraftClass;
}

export type LandingEntry = {
  /** UTC date of the flight, YYYY-MM-DD. */
  date: string;
  landingsDay: number;
  landingsNight: number;
};

export type CurrencyStatus = {
  current: boolean;
  /** Last date the requirement is still met with no further flying. */
  validUntil: string | null;
};

export type PassengerCurrency = {
  /** Landings inside the window, day and night together. */
  landings: number;
  nightLandings: number;
  day: CurrencyStatus;
  night: CurrencyStatus;
};

export function addDays(date: string, days: number): string {
  const result = new Date(`${date}T00:00:00Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

/**
 * A landing on day D counts for flights up to and including D + 90, so only
 * landings from the last 90 days can count today.
 */
export function passengerCurrency(
  entries: LandingEntry[],
  today: string,
  ruleset: Ruleset,
): PassengerCurrency {
  const rules = RULES[ruleset];
  const windowStart = addDays(today, -WINDOW_DAYS);
  const recent = entries
    .filter((entry) => entry.date >= windowStart && entry.date <= today)
    .sort((a, b) => b.date.localeCompare(a.date));

  let landings = 0;
  let nightLandings = 0;
  // Walking back from the newest flight, the dates on which each requirement
  // is first satisfied. Currency runs 90 days from those dates.
  let landingsMetOn: string | null = null;
  let nightMetOn: string | null = null;

  for (const entry of recent) {
    landings += entry.landingsDay + entry.landingsNight;
    nightLandings += entry.landingsNight;
    if (landingsMetOn === null && landings >= rules.landings) {
      landingsMetOn = entry.date;
    }
    if (nightMetOn === null && nightLandings >= rules.nightLandings) {
      nightMetOn = entry.date;
    }
  }

  const dayUntil = landingsMetOn && addDays(landingsMetOn, WINDOW_DAYS);
  const nightLandingsUntil = nightMetOn && addDays(nightMetOn, WINDOW_DAYS);
  // Night passengers need both requirements, so the earlier date is the limit.
  const nightUntil =
    dayUntil && nightLandingsUntil
      ? dayUntil < nightLandingsUntil
        ? dayUntil
        : nightLandingsUntil
      : null;

  return {
    landings,
    nightLandings,
    day: { current: dayUntil !== null, validUntil: dayUntil },
    night: { current: nightUntil !== null, validUntil: nightUntil },
  };
}
