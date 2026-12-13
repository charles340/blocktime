import { keepPreviousData, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api, type Aircraft, type Flight } from '../api/client';
import { errorMessage } from '../api/errors';
import { invalidateLogbook } from '../api/invalidate';
import { Field } from '../components/Field';
import { Notice } from '../components/Notice';
import { PageHeading } from '../components/PageHeading';
import {
  buttonDanger,
  buttonPrimary,
  buttonSecondary,
  card,
  input,
  linkButton,
  tableCell,
  tableHead,
} from '../components/ui';
import {
  formatDuration,
  formatUtcDate,
  formatUtcTime,
  FUNCTION_LABELS,
} from '../format';
import { useRules, type Ruleset } from '../rules';

type Filters = { from: string; to: string; aircraftId: string; q: string };

const NO_FILTERS: Filters = { from: '', to: '', aircraftId: '', q: '' };

/** The value once it has stopped changing for a moment, as while typing. */
function useSettled<T>(value: T, delayMs = 300) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return settled;
}

/** The instrument column an authority's logbook has, and what it is called. */
const INSTRUMENT_COLUMN = {
  easa: { field: 'ifrMinutes', label: 'IFR' },
  faa: { field: 'instrumentMinutes', label: 'Instrument' },
} as const satisfies Record<Ruleset, { field: keyof Flight; label: string }>;

const numeric = `${tableCell} text-right tabular-nums`;
const numericHead = `${tableHead} text-right`;

/** Address of the CSV download for what the table is showing. */
function exportUrl(filters: Filters, rules: Ruleset) {
  const query = new URLSearchParams({ rules });
  for (const [name, value] of Object.entries(filters)) {
    if (value) query.set(name, value);
  }
  return `/api/export/flights.csv?${query}`;
}

/** A part of the flight time, left blank when there was none. */
function partial(minutes: number, rules: Ruleset) {
  return minutes === 0 ? '' : formatDuration(minutes, rules);
}

/** What the printed page is limited to, as it has no filter controls. */
function describeFilters(filters: Filters, aircraft: Aircraft[]) {
  const parts = ['Flights'];
  if (filters.from) parts.push(`from ${filters.from}`);
  if (filters.to) parts.push(`to ${filters.to}`);
  const plane = aircraft.find((item) => String(item.id) === filters.aircraftId);
  if (plane) parts.push(`in ${plane.registration}`);
  if (filters.q.trim()) parts.push(`matching "${filters.q.trim()}"`);
  return `${parts.join(' ')}.`;
}

function sum(flights: Flight[], pick: (flight: Flight) => number) {
  return flights.reduce((total, flight) => total + pick(flight), 0);
}

export function LogbookPage() {
  const { rules } = useRules();
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState(NO_FILTERS);
  const [confirming, setConfirming] = useState<number | null>(null);
  const instrument = INSTRUMENT_COLUMN[rules];
  const filtered = filters !== NO_FILTERS;
  const search = useSettled(filters.q.trim());

  const aircraft = api.useQuery('get', '/api/aircraft');
  const flights = api.useQuery(
    'get',
    '/api/flights',
    {
      params: {
        query: {
          from: filters.from || undefined,
          to: filters.to || undefined,
          aircraftId: filters.aircraftId
            ? Number(filters.aircraftId)
            : undefined,
          q: search || undefined,
        },
      },
    },
    // Keeps the rows on screen while a changed filter is loading.
    { placeholderData: keepPreviousData },
  );

  const remove = api.useMutation('delete', '/api/flights/{id}', {
    onSuccess: () => invalidateLogbook(queryClient),
    onSettled: () => setConfirming(null),
  });

  function change(patch: Partial<Filters>) {
    const next = { ...filters, ...patch };
    const empty = !next.from && !next.to && !next.aircraftId && !next.q;
    setFilters(empty ? NO_FILTERS : next);
  }

  return (
    <>
      <PageHeading title="Logbook">
        <div className="flex gap-2 print:hidden">
          <button
            type="button"
            className={buttonSecondary}
            onClick={() => window.print()}
          >
            Print
          </button>
          <a
            href={exportUrl(filters, rules)}
            download
            className={buttonSecondary}
          >
            Export CSV
          </a>
          <Link to="/flights/new" className={buttonPrimary}>
            Log a flight
          </Link>
        </div>
      </PageHeading>

      <div className="mb-4 flex flex-wrap items-end gap-3 print:hidden">
        <div className="w-40">
          <Field label="From">
            {(control) => (
              <input
                {...control}
                type="date"
                className={input}
                value={filters.from}
                max={filters.to || undefined}
                onChange={(e) => change({ from: e.target.value })}
              />
            )}
          </Field>
        </div>
        <div className="w-40">
          <Field label="To">
            {(control) => (
              <input
                {...control}
                type="date"
                className={input}
                value={filters.to}
                min={filters.from || undefined}
                onChange={(e) => change({ to: e.target.value })}
              />
            )}
          </Field>
        </div>
        <div className="w-48">
          <Field label="Aircraft">
            {(control) => (
              <select
                {...control}
                className={input}
                value={filters.aircraftId}
                onChange={(e) => change({ aircraftId: e.target.value })}
              >
                <option value="">All aircraft</option>
                {aircraft.data?.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.registration} ({item.type})
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>
        <div className="w-56">
          <Field label="Search">
            {(control) => (
              <input
                {...control}
                type="search"
                className={input}
                value={filters.q}
                placeholder="Airport, aircraft, name, remark"
                maxLength={80}
                onChange={(e) => change({ q: e.target.value })}
              />
            )}
          </Field>
        </div>
        {filtered && (
          <button
            type="button"
            className={buttonSecondary}
            onClick={() => setFilters(NO_FILTERS)}
          >
            Clear filters
          </button>
        )}
      </div>

      {filtered && (
        <p className="mb-3 hidden text-sm print:block">
          {describeFilters(filters, aircraft.data ?? [])}
        </p>
      )}

      <div className="space-y-3">
        {remove.error && (
          <Notice tone="error">{errorMessage(remove.error)}</Notice>
        )}
        {flights.isError ? (
          <Notice tone="error">{errorMessage(flights.error)}</Notice>
        ) : flights.isPending ? (
          <Notice>Loading flights...</Notice>
        ) : flights.data.length === 0 ? (
          <Notice>
            {filtered
              ? 'No flights match these filters.'
              : 'No flights logged yet.'}
          </Notice>
        ) : (
          <div className={`${card} overflow-x-auto print:overflow-visible`}>
            <table className="w-full whitespace-nowrap">
              <thead>
                <tr>
                  <th className={tableHead}>Date</th>
                  <th className={tableHead}>Aircraft</th>
                  <th className={tableHead}>From</th>
                  <th className={tableHead}>To</th>
                  <th className={numericHead}>Total</th>
                  <th className={tableHead}>Function</th>
                  <th className={tableHead}>PIC</th>
                  <th className={numericHead}>Night</th>
                  <th className={numericHead}>{instrument.label}</th>
                  <th className={numericHead}>
                    <abbr title="Cross-country" className="no-underline">
                      XC
                    </abbr>
                  </th>
                  <th className={numericHead}>
                    <abbr
                      title="Landings by day and by night"
                      className="no-underline"
                    >
                      Ldg D/N
                    </abbr>
                  </th>
                  <th className={tableHead}>Remarks</th>
                  <th className={`${tableHead} print:hidden`}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {flights.data.map((flight) => (
                  <tr key={flight.id} className="print:break-inside-avoid">
                    <td className={`${tableCell} tabular-nums`}>
                      {formatUtcDate(flight.offBlock)}
                    </td>
                    <td className={tableCell}>
                      <span className="font-medium">
                        {flight.aircraft.registration}
                      </span>{' '}
                      <span className="text-ink-faint">
                        {flight.aircraft.type}
                      </span>
                    </td>
                    <td className={`${tableCell} tabular-nums`}>
                      {flight.departure}{' '}
                      <span className="text-ink-faint">
                        {formatUtcTime(flight.offBlock)}
                      </span>
                    </td>
                    <td className={`${tableCell} tabular-nums`}>
                      {flight.arrival}{' '}
                      <span className="text-ink-faint">
                        {formatUtcTime(flight.onBlock)}
                      </span>
                    </td>
                    <td className={`${numeric} font-medium`}>
                      {formatDuration(flight.totalMinutes, rules)}
                    </td>
                    <td className={tableCell}>
                      {FUNCTION_LABELS[rules][flight.pilotFunction]}
                    </td>
                    <td className={tableCell}>{flight.picName}</td>
                    <td className={numeric}>
                      {partial(flight.nightMinutes, rules)}
                    </td>
                    <td className={numeric}>
                      {partial(flight[instrument.field], rules)}
                    </td>
                    <td className={numeric}>
                      {partial(flight.crossCountryMinutes, rules)}
                    </td>
                    <td className={numeric}>
                      {flight.landingsDay}/{flight.landingsNight}
                    </td>
                    <td
                      className={`${tableCell} max-w-48 truncate text-ink-muted print:max-w-none print:whitespace-normal`}
                      title={flight.remarks}
                    >
                      {flight.remarks}
                    </td>
                    <td className={`${tableCell} text-right print:hidden`}>
                      {confirming === flight.id ? (
                        <span className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            className={buttonDanger}
                            disabled={remove.isPending}
                            onClick={() =>
                              remove.mutate({
                                params: { path: { id: flight.id } },
                              })
                            }
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            className={buttonSecondary}
                            onClick={() => setConfirming(null)}
                          >
                            Keep
                          </button>
                        </span>
                      ) : (
                        <span className="inline-flex gap-4">
                          <Link
                            to={`/flights/${flight.id}/edit`}
                            className={linkButton}
                          >
                            Edit
                          </Link>
                          <Link
                            to={`/flights/new?from=${flight.id}`}
                            className={linkButton}
                          >
                            Log again
                          </Link>
                          <button
                            type="button"
                            className={linkButton}
                            onClick={() => {
                              remove.reset();
                              setConfirming(flight.id);
                            }}
                          >
                            Delete
                          </button>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-medium">
                  <td className={tableCell} colSpan={4}>
                    {flights.data.length === 1
                      ? '1 flight'
                      : `${flights.data.length} flights`}
                  </td>
                  <td className={numeric}>
                    {formatDuration(
                      sum(flights.data, (f) => f.totalMinutes),
                      rules,
                    )}
                  </td>
                  <td className={tableCell} colSpan={2} />
                  <td className={numeric}>
                    {partial(
                      sum(flights.data, (f) => f.nightMinutes),
                      rules,
                    )}
                  </td>
                  <td className={numeric}>
                    {partial(
                      sum(flights.data, (f) => f[instrument.field]),
                      rules,
                    )}
                  </td>
                  <td className={numeric}>
                    {partial(
                      sum(flights.data, (f) => f.crossCountryMinutes),
                      rules,
                    )}
                  </td>
                  <td className={numeric}>
                    {sum(flights.data, (f) => f.landingsDay)}/
                    {sum(flights.data, (f) => f.landingsNight)}
                  </td>
                  <td className={tableCell} />
                  <td className={`${tableCell} print:hidden`} />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
