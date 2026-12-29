import type { ReactNode } from 'react';
import type { Metar } from '../api/client';
import {
  formatCeiling,
  formatClouds,
  formatPressure,
  formatUtcDate,
  formatUtcTime,
  formatVisibility,
  formatWind,
} from '../format';
import type { Ruleset } from '../rules';
import { CategoryBadge } from './CategoryBadge';
import { RawReport } from './RawReport';
import { card } from './ui';

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs tracking-wide text-ink-faint uppercase">
        {label}
      </dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

export function MetarCard({ metar, rules }: { metar: Metar; rules: Ruleset }) {
  return (
    <section className={`${card} p-5`}>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-medium">Latest observation</h2>
        {metar.flightCategory && (
          <CategoryBadge category={metar.flightCategory} />
        )}
        <span className="text-sm text-ink-faint">
          {formatUtcDate(metar.observedAt)} {formatUtcTime(metar.observedAt)}{' '}
          UTC
        </span>
      </div>
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        <Fact label="Wind">{formatWind(metar.wind)}</Fact>
        <Fact label="Visibility">
          {metar.visibility
            ? formatVisibility(metar.visibility, rules)
            : 'Not reported'}
        </Fact>
        <Fact label="Weather">{metar.weather ?? 'None reported'}</Fact>
        <Fact label="Ceiling">{formatCeiling(metar.ceilingFt)}</Fact>
        <Fact label="Clouds">{formatClouds(metar.clouds)}</Fact>
        <Fact label="Temperature">
          {metar.temperatureC === null
            ? 'Not reported'
            : `${metar.temperatureC} °C`}
        </Fact>
        <Fact label="Dew point">
          {metar.dewpointC === null ? 'Not reported' : `${metar.dewpointC} °C`}
        </Fact>
        <Fact label={rules === 'faa' ? 'Altimeter' : 'QNH'}>
          {metar.altimeterHpa === null
            ? 'Not reported'
            : formatPressure(metar.altimeterHpa, rules)}
        </Fact>
      </dl>
      <RawReport text={metar.raw} />
    </section>
  );
}
