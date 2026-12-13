import type { ReactNode } from 'react';
import { api, type Currency, type PeriodTotals } from '../api/client';
import { errorMessage } from '../api/errors';
import { Notice } from '../components/Notice';
import { PageHeading } from '../components/PageHeading';
import { card, tableCell, tableHead } from '../components/ui';
import { formatDuration, FUNCTION_LABELS, GROUP_NAMES } from '../format';
import { useRules, type Ruleset } from '../rules';

type Row = {
  label: string;
  value: (totals: PeriodTotals, rules: Ruleset) => string;
};

const time =
  (field: keyof PeriodTotals) => (totals: PeriodTotals, rules: Ruleset) =>
    formatDuration(totals[field], rules);
const count = (field: keyof PeriodTotals) => (totals: PeriodTotals) =>
  String(totals[field]);

function totalRows(rules: Ruleset): Row[] {
  const labels = FUNCTION_LABELS[rules];
  return [
    { label: 'Flights', value: count('flights') },
    { label: 'Total time', value: time('totalMinutes') },
    { label: labels.pic, value: time('picMinutes') },
    { label: labels.copilot, value: time('copilotMinutes') },
    { label: labels.dual, value: time('dualMinutes') },
    { label: labels.instructor, value: time('instructorMinutes') },
    { label: 'Night', value: time('nightMinutes') },
    rules === 'faa'
      ? { label: 'Instrument', value: time('instrumentMinutes') }
      : { label: 'IFR', value: time('ifrMinutes') },
    { label: 'Cross-country', value: time('crossCountryMinutes') },
    { label: 'Single-engine', value: time('singleEngineMinutes') },
    { label: 'Multi-engine', value: time('multiEngineMinutes') },
    { label: 'Day landings', value: count('landingsDay') },
    { label: 'Night landings', value: count('landingsNight') },
    { label: 'Approaches', value: count('approaches') },
    { label: 'Holds', value: count('holds') },
  ];
}

const RULE_TEXT: Record<Ruleset, string> = {
  easa: 'FCL.060(b): three take-offs and landings in the last 90 days to carry passengers, one of them at night to carry them at night.',
  faa: '14 CFR 61.57: three takeoffs and landings in the last 90 days to carry passengers, and three at night to a full stop to carry them at night.',
};

const numeric = `${tableCell} text-right tabular-nums`;
const numericHead = `${tableHead} text-right`;

type StatusProps = {
  label: string;
  status: Currency['groups'][number]['day'];
  have: number;
  need: number;
};

function Status({ label, status, have, need }: StatusProps) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <dt className="text-ink-muted">{label}</dt>
      <dd className="text-right">
        {status.current ? (
          <>
            <span className="font-medium text-ok">Current</span>{' '}
            <span className="text-ink-faint">until {status.validUntil}</span>
          </>
        ) : (
          <>
            <span className="font-medium text-danger">Not current</span>{' '}
            <span className="text-ink-faint">
              {have} of {need} landings
            </span>
          </>
        )}
      </dd>
    </div>
  );
}

type InstrumentProps = {
  instrument: NonNullable<Currency['instrument']>;
  asOf: string;
};

function dayAfter(date: string) {
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}

/** FAA 61.57(c), with what it takes to regain it once it has lapsed. */
function InstrumentCurrency({ instrument, asOf }: InstrumentProps) {
  const { validUntil, regainBy } = instrument;
  let status: ReactNode;
  let next: string | null = null;
  if (instrument.current) {
    status = (
      <>
        <span className="font-medium text-ok">Current</span>{' '}
        <span className="text-ink-faint">until {validUntil}</span>
      </>
    );
  } else {
    status = (
      <>
        <span className="font-medium text-danger">Not current</span>
        {validUntil && (
          <span className="text-ink-faint"> since {dayAfter(validUntil)}</span>
        )}
      </>
    );
    if (regainBy === null) {
      next =
        'The flights logged so far do not add up to six approaches and a hold.';
    } else if (regainBy >= asOf) {
      next = `Until ${regainBy}, the missing approaches and holds can be flown with a safety pilot. After that it takes an instrument proficiency check.`;
    } else {
      next =
        'More than six calendar months have passed, so it takes an instrument proficiency check.';
    }
  }

  return (
    <div className={`${card} max-w-md p-4`}>
      <dl className="space-y-1.5 text-sm">
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-ink-muted">Status</dt>
          <dd className="text-right">{status}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-ink-muted">Approaches</dt>
          <dd className="text-right tabular-nums">
            {instrument.approaches} of {instrument.requiredApproaches}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-ink-muted">Holds</dt>
          <dd className="text-right tabular-nums">
            {instrument.holds} of {instrument.requiredHolds}
          </dd>
        </div>
      </dl>
      <p className="mt-3 text-xs text-ink-faint">
        Counted from {instrument.since}.{next && ` ${next}`}
      </p>
    </div>
  );
}

function CurrencySection() {
  const { rules } = useRules();
  const currency = api.useQuery('get', '/api/currency', {
    params: { query: { rules } },
  });

  return (
    <section className="mb-10">
      <h2 className="mb-1 text-lg font-medium">Passenger currency</h2>
      <p className="mb-4 max-w-3xl text-sm text-ink-muted">
        {RULE_TEXT[rules]}
      </p>
      {currency.isError ? (
        <Notice tone="error">{errorMessage(currency.error)}</Notice>
      ) : currency.isPending ? (
        <Notice>Loading currency...</Notice>
      ) : currency.data.groups.length === 0 ? (
        <Notice>
          No landings in the last {currency.data.windowDays} days.
        </Notice>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {currency.data.groups.map((group) => (
            <div key={group.group} className={`${card} p-4`}>
              <h3 className="mb-3 font-medium">
                {GROUP_NAMES[group.group]}{' '}
                <span className="text-sm font-normal text-ink-faint uppercase">
                  {group.group}
                </span>
              </h3>
              <dl className="space-y-1.5">
                <Status
                  label="By day"
                  status={group.day}
                  have={group.landings}
                  need={currency.data.requiredLandings}
                />
                <Status
                  label="By night"
                  status={group.night}
                  have={group.nightLandings}
                  need={currency.data.requiredNightLandings}
                />
              </dl>
            </div>
          ))}
        </div>
      )}
      {currency.data?.instrument && (
        <>
          <h2 className="mt-8 mb-1 text-lg font-medium">Instrument currency</h2>
          <p className="mb-4 max-w-3xl text-sm text-ink-muted">
            14 CFR 61.57(c): six instrument approaches and holding in the six
            calendar months before the month of the flight, to act as pilot in
            command under IFR. Flights in touring motor gliders are not counted.
          </p>
          <InstrumentCurrency
            instrument={currency.data.instrument}
            asOf={currency.data.asOf}
          />
        </>
      )}
    </section>
  );
}

function TotalsSection() {
  const { rules } = useRules();
  const totals = api.useQuery('get', '/api/totals');

  if (totals.isError) {
    return <Notice tone="error">{errorMessage(totals.error)}</Notice>;
  }
  if (totals.isPending) return <Notice>Loading totals...</Notice>;

  const { allTime, last12Months, last90Days, byType } = totals.data;

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[3fr_2fr]">
      <section>
        <h2 className="mb-3 text-lg font-medium">Flight time</h2>
        <div className={`${card} overflow-x-auto`}>
          <table className="w-full whitespace-nowrap">
            <thead>
              <tr>
                <th className={tableHead}>
                  <span className="sr-only">Kind of time</span>
                </th>
                <th className={numericHead}>Last 90 days</th>
                <th className={numericHead}>Last 12 months</th>
                <th className={numericHead}>All time</th>
              </tr>
            </thead>
            <tbody>
              {totalRows(rules).map((row) => (
                <tr key={row.label}>
                  <th
                    scope="row"
                    className={`${tableCell} text-left font-normal`}
                  >
                    {row.label}
                  </th>
                  <td className={numeric}>{row.value(last90Days, rules)}</td>
                  <td className={numeric}>{row.value(last12Months, rules)}</td>
                  <td className={`${numeric} font-medium`}>
                    {row.value(allTime, rules)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-medium">By aircraft type</h2>
        {byType.length === 0 ? (
          <Notice>No flights logged yet.</Notice>
        ) : (
          <div className={`${card} overflow-x-auto`}>
            <table className="w-full whitespace-nowrap">
              <thead>
                <tr>
                  <th className={tableHead}>Type</th>
                  <th className={numericHead}>Flights</th>
                  <th className={numericHead}>Total time</th>
                  <th className={numericHead}>PIC</th>
                  <th className={numericHead}>Last flown</th>
                </tr>
              </thead>
              <tbody>
                {byType.map((row) => (
                  <tr key={row.type}>
                    <td className={`${tableCell} font-medium`}>{row.type}</td>
                    <td className={numeric}>{row.flights}</td>
                    <td className={numeric}>
                      {formatDuration(row.totalMinutes, rules)}
                    </td>
                    <td className={numeric}>
                      {formatDuration(row.picMinutes, rules)}
                    </td>
                    <td className={numeric}>{row.lastFlown}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export function TotalsPage() {
  return (
    <>
      <PageHeading title="Totals" />
      <CurrencySection />
      <TotalsSection />
    </>
  );
}
