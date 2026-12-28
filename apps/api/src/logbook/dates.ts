// Logbook dates are UTC calendar days, written YYYY-MM-DD.

export function utcDate(instant: Date): string {
  return instant.toISOString().slice(0, 10);
}

/** Midnight UTC at the start of the day. */
export function startOfDay(date: string): Date {
  return new Date(`${date}T00:00:00Z`);
}

export function addDays(date: string, days: number): string {
  const result = startOfDay(date);
  result.setUTCDate(result.getUTCDate() + days);
  return utcDate(result);
}
