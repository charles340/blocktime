import { api } from '../api/client';
import { formatUtcTime } from '../format';
import type { Ruleset } from '../rules';

const HOUR_MS = 60 * 60_000;

/** Twilight, sunrise and sunset at the station today, in UTC. */
export function SunLine({ icao, rules }: { icao: string; rules: Ruleset }) {
  const sun = api.useQuery('get', '/api/sun', {
    params: { query: { station: icao } },
  });
  if (!sun.data) return null;

  const { civilDawn, sunrise, sunset, civilDusk } = sun.data;
  const parts = [
    civilDawn && `civil dawn ${formatUtcTime(civilDawn)}`,
    sunrise && `sunrise ${formatUtcTime(sunrise)}`,
    sunset && `sunset ${formatUtcTime(sunset)}`,
    civilDusk && `civil dusk ${formatUtcTime(civilDusk)}`,
  ].filter(Boolean);
  if (parts.length === 0) return null;
  // 61.57(b) counts landings from an hour after sunset.
  const faaNight =
    rules === 'faa' && sunset
      ? `Night landings count for passenger currency from ${formatUtcTime(
          new Date(Date.parse(sunset) + HOUR_MS).toISOString(),
        )}.`
      : null;

  return (
    <p className="text-sm text-ink-muted">
      Sun on {sun.data.date} (UTC): {parts.join(', ')}.{' '}
      {rules === 'easa' && civilDusk && 'Night starts at civil dusk.'}
      {faaNight}
    </p>
  );
}
