// FAA instrument currency, 14 CFR 61.57(c)(1). To act as pilot in command
// under IFR, or in weather below VFR minimums, a pilot must have flown six
// instrument approaches, holding procedures and tasks, and intercepting and
// tracking courses within the six calendar months before the month of the
// flight. The logbook counts approaches and holds and takes course tracking
// to come with them. Experience flown earlier in the current month counts
// too, so currency runs to the end of the sixth calendar month after the
// month in which the requirement was met.
//
// 61.57(d): for six calendar months after that, the missing experience can
// still be flown with a safety pilot. After them only an instrument
// proficiency check restores currency.

import { addDays } from './currency';

export const REQUIRED_APPROACHES = 6;
export const REQUIRED_HOLDS = 1;
const LOOKBACK_MONTHS = 6;
const GRACE_MONTHS = 6;

export type InstrumentEntry = {
  /** UTC date of the flight, YYYY-MM-DD. */
  date: string;
  approaches: number;
  holds: number;
};

export type InstrumentCurrency = {
  /** First day of the six calendar months before this one. */
  since: string;
  /** Flown from that day to today. */
  approaches: number;
  holds: number;
  current: boolean;
  /**
   * Last day of currency from the logged flights, in the past when it has
   * lapsed. Null when the logbook never meets the requirement.
   */
  validUntil: string | null;
  /**
   * Last day on which the missing experience can be flown with a safety
   * pilot. After it, an instrument proficiency check is needed.
   */
  regainBy: string | null;
};

/** Months since year 0, so that calendar months can be counted. */
function monthIndex(date: string) {
  return Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1;
}

function firstDayOf(month: number) {
  const year = Math.floor(month / 12);
  const number = (month % 12) + 1;
  return `${year}-${String(number).padStart(2, '0')}-01`;
}

function lastDayOf(month: number) {
  return addDays(firstDayOf(month + 1), -1);
}

export function instrumentCurrency(
  entries: InstrumentEntry[],
  today: string,
): InstrumentCurrency {
  const windowStart = monthIndex(today) - LOOKBACK_MONTHS;
  const past = entries
    .filter((entry) => entry.date <= today)
    .sort((a, b) => b.date.localeCompare(a.date));

  // Walking back from the newest flight, the month in which the requirement
  // is first met is the latest month it can be counted from.
  let metIn: number | null = null;
  let approaches = 0;
  let holds = 0;
  for (const entry of past) {
    approaches += entry.approaches;
    holds += entry.holds;
    if (approaches >= REQUIRED_APPROACHES && holds >= REQUIRED_HOLDS) {
      metIn = monthIndex(entry.date);
      break;
    }
  }

  const recent = past.filter((entry) => monthIndex(entry.date) >= windowStart);
  const validUntil = metIn === null ? null : lastDayOf(metIn + LOOKBACK_MONTHS);

  return {
    since: firstDayOf(windowStart),
    approaches: recent.reduce((sum, entry) => sum + entry.approaches, 0),
    holds: recent.reduce((sum, entry) => sum + entry.holds, 0),
    current: validUntil !== null && validUntil >= today,
    validUntil,
    regainBy:
      metIn === null ? null : lastDayOf(metIn + LOOKBACK_MONTHS + GRACE_MONTHS),
  };
}
