import { api } from '../api/client';
import {
  formatCeiling,
  formatUtcTime,
  formatVisibility,
  formatWind,
} from '../format';
import { useRules } from '../rules';
import { CategoryBadge } from './CategoryBadge';

const ICAO = /^[A-Z0-9]{4}$/;
const TWO_MINUTES = 2 * 60 * 1000;

/**
 * The latest observation for an airport, in one line under a form field.
 * Only four-character codes are looked up, because the weather source knows
 * stations by ICAO code.
 */
export function AirportWeather({ code }: { code: string }) {
  const { rules } = useRules();
  const icao = code.trim().toUpperCase();
  const known = ICAO.test(icao);

  const report = api.useQuery(
    'get',
    '/api/weather/{icao}',
    { params: { path: { icao } } },
    { enabled: known, staleTime: TWO_MINUTES },
  );

  if (!known) return null;

  const line =
    'mt-1 flex flex-wrap items-center gap-x-2 text-xs text-slate-600';
  if (report.isPending) return <p className={line}>Checking weather...</p>;
  if (report.isError) {
    return <p className={line}>No weather available for {icao}</p>;
  }

  const { metar } = report.data;
  if (!metar) return <p className={line}>No current observation</p>;

  return (
    <p className={line}>
      {metar.flightCategory && (
        <CategoryBadge category={metar.flightCategory} />
      )}
      <span>
        {[
          formatWind(metar.wind),
          metar.visibility && formatVisibility(metar.visibility, rules),
          formatCeiling(metar.ceilingFt).toLowerCase(),
        ]
          .filter(Boolean)
          .join(', ')}
      </span>
      <span className="text-slate-400">
        at {formatUtcTime(metar.observedAt)} UTC
      </span>
    </p>
  );
}
