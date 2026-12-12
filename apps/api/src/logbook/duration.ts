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
