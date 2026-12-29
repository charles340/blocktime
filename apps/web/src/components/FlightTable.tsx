import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { api, type Flight } from '../api/client';
import { errorMessage } from '../api/errors';
import { invalidateLogbook } from '../api/invalidate';
import {
  formatDuration,
  formatUtcDate,
  formatUtcTime,
  FUNCTION_LABELS,
} from '../format';
import { useRules, type Ruleset } from '../rules';
import { Notice } from './Notice';
import {
  buttonDanger,
  buttonSecondary,
  card,
  linkButton,
  numericCell,
  numericHead,
  tableCell,
  tableHead,
} from './ui';

/** The instrument column an authority's logbook has, and what it is called. */
const INSTRUMENT_COLUMN = {
  easa: { field: 'ifrMinutes', label: 'IFR' },
  faa: { field: 'instrumentMinutes', label: 'Instrument' },
} as const satisfies Record<Ruleset, { field: keyof Flight; label: string }>;

/** A part of the flight time, left blank when there was none. */
function partial(minutes: number, rules: Ruleset) {
  return minutes === 0 ? '' : formatDuration(minutes, rules);
}

function sum(flights: Flight[], pick: (flight: Flight) => number) {
  return flights.reduce((total, flight) => total + pick(flight), 0);
}

export function FlightTable({ flights }: { flights: Flight[] }) {
  const { rules } = useRules();
  const queryClient = useQueryClient();
  // The id of the flight whose Delete was pressed and is waiting for a yes.
  const [confirming, setConfirming] = useState<number | null>(null);
  const instrument = INSTRUMENT_COLUMN[rules];

  const remove = api.useMutation('delete', '/api/flights/{id}', {
    onSuccess: () => invalidateLogbook(queryClient),
    onSettled: () => setConfirming(null),
  });

  return (
    <>
      {remove.error && (
        <Notice tone="error">{errorMessage(remove.error)}</Notice>
      )}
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
            {flights.map((flight) => (
              <tr key={flight.id} className="print:break-inside-avoid">
                <td className={`${tableCell} tabular-nums`}>
                  {formatUtcDate(flight.offBlock)}
                </td>
                <td className={tableCell}>
                  <span className="font-medium">
                    {flight.aircraft.registration}
                  </span>{' '}
                  <span className="text-ink-faint">{flight.aircraft.type}</span>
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
                <td className={`${numericCell} font-medium`}>
                  {formatDuration(flight.totalMinutes, rules)}
                </td>
                <td className={tableCell}>
                  {FUNCTION_LABELS[rules][flight.pilotFunction]}
                </td>
                <td className={tableCell}>{flight.picName}</td>
                <td className={numericCell}>
                  {partial(flight.nightMinutes, rules)}
                </td>
                <td className={numericCell}>
                  {partial(flight[instrument.field], rules)}
                </td>
                <td className={numericCell}>
                  {partial(flight.crossCountryMinutes, rules)}
                </td>
                <td className={numericCell}>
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
                          remove.mutate({ params: { path: { id: flight.id } } })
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
                {flights.length === 1
                  ? '1 flight'
                  : `${flights.length} flights`}
              </td>
              <td className={numericCell}>
                {formatDuration(
                  sum(flights, (f) => f.totalMinutes),
                  rules,
                )}
              </td>
              <td className={tableCell} colSpan={2} />
              <td className={numericCell}>
                {partial(
                  sum(flights, (f) => f.nightMinutes),
                  rules,
                )}
              </td>
              <td className={numericCell}>
                {partial(
                  sum(flights, (f) => f[instrument.field]),
                  rules,
                )}
              </td>
              <td className={numericCell}>
                {partial(
                  sum(flights, (f) => f.crossCountryMinutes),
                  rules,
                )}
              </td>
              <td className={numericCell}>
                {sum(flights, (f) => f.landingsDay)}/
                {sum(flights, (f) => f.landingsNight)}
              </td>
              <td className={tableCell} />
              <td className={`${tableCell} print:hidden`} />
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  );
}
