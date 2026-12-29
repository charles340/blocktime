import type { Taf, TafPeriod } from '../api/client';
import {
  formatClouds,
  formatUtcDayTime,
  formatUtcTime,
  formatVisibility,
  formatWind,
} from '../format';
import type { Ruleset } from '../rules';
import { CategoryBadge } from './CategoryBadge';
import { RawReport } from './RawReport';
import { card, tableCell, tableHead } from './ui';

function changeLabel(period: TafPeriod) {
  if (period.change === null) return 'Initial';
  if (period.change === 'PROB') return `PROB${period.probability ?? ''}`;
  if (period.probability !== null) {
    return `PROB${period.probability} ${period.change}`;
  }
  return period.change;
}

export function TafCard({ taf, rules }: { taf: Taf; rules: Ruleset }) {
  return (
    <section className={`${card} p-5`}>
      <div className="mb-4 flex flex-wrap items-baseline gap-3">
        <h2 className="text-lg font-medium">Forecast</h2>
        <span className="text-sm text-ink-faint">
          {formatUtcDayTime(taf.validFrom)} to {formatUtcDayTime(taf.validTo)}{' '}
          UTC, issued {formatUtcTime(taf.issuedAt)}
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full whitespace-nowrap">
          <thead>
            <tr>
              <th className={tableHead}>From</th>
              <th className={tableHead}>To</th>
              <th className={tableHead}>Change</th>
              <th className={tableHead}>Wind</th>
              <th className={tableHead}>Visibility</th>
              <th className={tableHead}>Weather</th>
              <th className={tableHead}>Clouds</th>
              <th className={tableHead}>Category</th>
            </tr>
          </thead>
          <tbody>
            {taf.periods.map((period, index) => (
              <tr key={`${period.from}-${index}`}>
                <td className={`${tableCell} tabular-nums`}>
                  {formatUtcDayTime(period.from)}
                </td>
                <td className={`${tableCell} tabular-nums`}>
                  {formatUtcDayTime(period.to)}
                </td>
                <td className={tableCell}>{changeLabel(period)}</td>
                <td className={tableCell}>
                  {period.wind.speedKt === null ? '' : formatWind(period.wind)}
                </td>
                <td className={tableCell}>
                  {period.visibility &&
                    formatVisibility(period.visibility, rules)}
                </td>
                <td className={tableCell}>{period.weather}</td>
                <td className={tableCell}>
                  {period.clouds.length > 0 && formatClouds(period.clouds)}
                </td>
                <td className={tableCell}>
                  {period.flightCategory && (
                    <CategoryBadge category={period.flightCategory} />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <RawReport text={taf.raw} />
    </section>
  );
}
