import type { Ruleset } from './currency';

/**
 * A flight time as a logbook shows it: hours and minutes under EASA rules,
 * hours and tenths under FAA rules.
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

/**
 * Minutes from a time as either logbook writes it: 1:30 or 1.5. An empty
 * cell is no time. Anything else gives undefined.
 */
export function parseDuration(text: string): number | undefined {
  const value = text.trim();
  if (value === '') return 0;
  const clock = /^(\d{1,3}):([0-5]\d)$/.exec(value);
  if (clock) return Number(clock[1]) * 60 + Number(clock[2]);
  if (/^\d{1,3}(\.\d+)?$/.test(value)) return Math.round(Number(value) * 60);
  return undefined;
}
