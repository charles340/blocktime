import { keepPreviousData } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api/client';
import { errorMessage } from '../api/errors';
import {
  describeFilters,
  FlightFilters,
  NO_FILTERS,
  type Filters,
} from '../components/FlightFilters';
import { FlightTable } from '../components/FlightTable';
import { Notice } from '../components/Notice';
import { PageHeading } from '../components/PageHeading';
import { buttonPrimary, buttonSecondary } from '../components/ui';
import { useRules, type Ruleset } from '../rules';
import { useSettled } from '../useSettled';

/** Address of the CSV download for what the table is showing. */
function exportUrl(filters: Filters, rules: Ruleset) {
  const query = new URLSearchParams({ rules });
  for (const [name, value] of Object.entries(filters)) {
    if (value) query.set(name, value);
  }
  return `/api/export/flights.csv?${query}`;
}

export function LogbookPage() {
  const { rules } = useRules();
  const [filters, setFilters] = useState(NO_FILTERS);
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

      <FlightFilters
        filters={filters}
        aircraft={aircraft.data ?? []}
        onChange={setFilters}
      />
      {filtered && (
        <p className="mb-3 hidden text-sm print:block">
          {describeFilters(filters, aircraft.data ?? [])}
        </p>
      )}

      <div className="space-y-3">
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
          <FlightTable flights={flights.data} />
        )}
      </div>
    </>
  );
}
