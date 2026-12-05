// Recent experience for carrying passengers, following EASA FCL.060(b):
// three take-offs and landings in the preceding 90 days in the same class,
// and for night flights at least one of them at night. The night rule does
// not apply to instrument rating holders, which this logbook does not track.

export const WINDOW_DAYS = 90;
export const REQUIRED_LANDINGS = 3;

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
): PassengerCurrency {
  const windowStart = addDays(today, -WINDOW_DAYS);
  const recent = entries
    .filter((entry) => entry.date >= windowStart && entry.date <= today)
    .sort((a, b) => b.date.localeCompare(a.date));

  let landings = 0;
  let nightLandings = 0;
  let thirdLanding: string | null = null;
  let lastNightLanding: string | null = null;

  for (const entry of recent) {
    landings += entry.landingsDay + entry.landingsNight;
    nightLandings += entry.landingsNight;
    if (thirdLanding === null && landings >= REQUIRED_LANDINGS) {
      thirdLanding = entry.date;
    }
    if (lastNightLanding === null && entry.landingsNight > 0) {
      lastNightLanding = entry.date;
    }
  }

  const dayUntil = thirdLanding && addDays(thirdLanding, WINDOW_DAYS);
  const nightLandingUntil =
    lastNightLanding && addDays(lastNightLanding, WINDOW_DAYS);
  // Night passengers need both the three landings and the night landing, so
  // the earlier of the two dates is the limit.
  const nightUntil =
    dayUntil && nightLandingUntil
      ? dayUntil < nightLandingUntil
        ? dayUntil
        : nightLandingUntil
      : null;

  return {
    landings,
    nightLandings,
    day: { current: dayUntil !== null, validUntil: dayUntil },
    night: { current: nightUntil !== null, validUntil: nightUntil },
  };
}
