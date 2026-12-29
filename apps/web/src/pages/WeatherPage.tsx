import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import { api, type WeatherReport } from '../api/client';
import { errorMessage } from '../api/errors';
import { Field } from '../components/Field';
import { MetarCard } from '../components/MetarCard';
import { Notice } from '../components/Notice';
import { PageHeading } from '../components/PageHeading';
import { SunLine } from '../components/SunLine';
import { TafCard } from '../components/TafCard';
import { buttonPrimary, input } from '../components/ui';
import { useRules, type Ruleset } from '../rules';

const ICAO = /^[A-Z0-9]{4}$/;
const TWO_MINUTES = 2 * 60 * 1000;
const FEET_PER_METRE = 3.28084;
const MAX_SHORTCUTS = 8;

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
