import { useState, type FormEvent, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import {
  api,
  type Metar,
  type Taf,
  type TafPeriod,
  type WeatherReport,
} from '../api/client';
import { errorMessage } from '../api/errors';
import { CategoryBadge } from '../components/CategoryBadge';
import { Field } from '../components/Field';
import { Notice } from '../components/Notice';
import { PageHeading } from '../components/PageHeading';
import {
  buttonPrimary,
  card,
  input,
  tableCell,
  tableHead,
} from '../components/ui';
import {
  formatCeiling,
  formatPressure,
  formatUtcDate,
  formatUtcTime,
  formatVisibility,
  formatWind,
} from '../format';
import { useRules, type Ruleset } from '../rules';

const ICAO = /^[A-Z0-9]{4}$/;
const TWO_MINUTES = 2 * 60 * 1000;
const FEET_PER_METRE = 3.28084;
const MAX_SHORTCUTS = 8;

const COVER_NAMES: Record<string, string> = {
  FEW: 'Few',
  SCT: 'Scattered',
  BKN: 'Broken',
  OVC: 'Overcast',
  OVX: 'Sky obscured',
  NSC: 'No significant cloud',
  NCD: 'No cloud detected',
  SKC: 'Sky clear',
  CLR: 'Clear below 12,000 ft',
  CAVOK: 'Cloud and visibility OK',
};

/** Day and time of a forecast boundary, as "12 Dec 09:00". */
function formatUtcDayTime(iso: string) {
  const day = new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
  return `${day} ${formatUtcTime(iso)}`;
}

function formatClouds(clouds: Metar['clouds']) {
  if (clouds.length === 0) return 'None reported';
  return clouds
    .map((layer) => {
      const name = COVER_NAMES[layer.cover] ?? layer.cover;
      return layer.baseFt === null ? name : `${name} ${layer.baseFt} ft`;
    })
    .join(', ');
}

function changeLabel(period: TafPeriod) {
  if (period.change === null) return 'Initial';
  if (period.change === 'PROB') return `PROB${period.probability ?? ''}`;
  if (period.probability !== null) {
    return `PROB${period.probability} ${period.change}`;
  }
  return period.change;
}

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

function Raw({ text }: { text: string }) {
  return (
    <p className="mt-4 rounded bg-canvas px-3 py-2 font-mono text-xs break-words text-ink-soft">
      {text}
    </p>
  );
}

function MetarCard({ metar, rules }: { metar: Metar; rules: Ruleset }) {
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
      <Raw text={metar.raw} />
    </section>
  );
}

function TafCard({ taf, rules }: { taf: Taf; rules: Ruleset }) {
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
      <Raw text={taf.raw} />
    </section>
  );
}

const HOUR_MS = 60 * 60_000;

/** Twilight, sunrise and sunset at the station today, in UTC. */
function SunLine({ icao, rules }: { icao: string; rules: Ruleset }) {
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

function Report({ report, rules }: { report: WeatherReport; rules: Ruleset }) {
  const { station, metar, taf } = report;
  return (
    <div className="space-y-6">
      <p className="text-sm text-ink-muted">
        <span className="text-base font-medium text-ink">
          {station.name ?? station.icao}
        </span>{' '}
        {station.icao}
        {station.elevationM !== null &&
          `, elevation ${Math.round(station.elevationM * FEET_PER_METRE)} ft`}
      </p>
      <SunLine icao={station.icao} rules={rules} />
      {metar ? (
        <MetarCard metar={metar} rules={rules} />
      ) : (
        <Notice>No current observation for this station.</Notice>
      )}
      {taf ? (
        <TafCard taf={taf} rules={rules} />
      ) : (
        <Notice>No forecast is issued for this station.</Notice>
      )}
    </div>
  );
}

/** Airports from the most recent flights, to look up without typing. */
function useLogbookStations() {
  const flights = api.useQuery('get', '/api/flights', {});
  const codes: string[] = [];
  for (const flight of flights.data ?? []) {
    for (const code of [flight.departure, flight.arrival]) {
      if (ICAO.test(code) && !codes.includes(code)) codes.push(code);
    }
    if (codes.length >= MAX_SHORTCUTS) break;
  }
  return codes.slice(0, MAX_SHORTCUTS);
}

export function WeatherPage() {
  const { rules } = useRules();
  const [params, setParams] = useSearchParams();
  const station = (params.get('station') ?? '').toUpperCase();
  const [typed, setTyped] = useState(station);
  const [problem, setProblem] = useState<string>();
  const shortcuts = useLogbookStations();
  const valid = ICAO.test(station);

  const report = api.useQuery(
    'get',
    '/api/weather/{icao}',
    { params: { path: { icao: station } } },
    { enabled: valid, staleTime: TWO_MINUTES },
  );

  function show(code: string) {
    setTyped(code);
    setProblem(undefined);
    setParams({ station: code });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const code = typed.trim().toUpperCase();
    if (!ICAO.test(code)) {
      setProblem('Enter a four-character ICAO code such as LDZA or KBOS');
      return;
    }
    show(code);
  }

  return (
    <>
      <PageHeading title="Weather" />
      <form
        onSubmit={submit}
        className="mb-3 flex items-start gap-3"
        noValidate
      >
        <div className="w-56">
          <Field label="Station" error={problem}>
            {(control) => (
              <input
                {...control}
                className={`${input} uppercase placeholder:normal-case`}
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                placeholder="ICAO code"
                maxLength={4}
                autoComplete="off"
              />
            )}
          </Field>
        </div>
        <button type="submit" className={`${buttonPrimary} mt-6`}>
          Get weather
        </button>
      </form>

      {shortcuts.length > 0 && (
        <p className="mb-6 flex flex-wrap items-center gap-2 text-sm text-ink-muted">
          From your logbook:
          {shortcuts.map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => show(code)}
              className="rounded border border-line-strong bg-surface px-2 py-0.5 font-medium text-ink-soft hover:bg-canvas"
            >
              {code}
            </button>
          ))}
        </p>
      )}

      {!valid ? (
        <Notice>
          Look up a station to see its latest METAR and the current TAF.
        </Notice>
      ) : report.isError ? (
        <Notice tone="error">{errorMessage(report.error)}</Notice>
      ) : report.isPending ? (
        <Notice>Loading weather for {station}...</Notice>
      ) : (
        <Report report={report.data} rules={rules} />
      )}
    </>
  );
}
