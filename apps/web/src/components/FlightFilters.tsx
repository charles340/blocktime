import type { Aircraft } from '../api/client';
import { Field } from './Field';
import { buttonSecondary, input } from './ui';

export type Filters = {
  from: string;
  to: string;
  aircraftId: string;
  q: string;
};

// Always this same object when nothing is set, so the page can tell with a
// plain comparison.
export const NO_FILTERS: Filters = { from: '', to: '', aircraftId: '', q: '' };

/** What the printed page is limited to, as it has no filter controls. */
export function describeFilters(filters: Filters, aircraft: Aircraft[]) {
  const parts = ['Flights'];
  if (filters.from) parts.push(`from ${filters.from}`);
  if (filters.to) parts.push(`to ${filters.to}`);
  const plane = aircraft.find((item) => String(item.id) === filters.aircraftId);
  if (plane) parts.push(`in ${plane.registration}`);
  if (filters.q.trim()) parts.push(`matching "${filters.q.trim()}"`);
  return `${parts.join(' ')}.`;
}

type Props = {
  filters: Filters;
  aircraft: Aircraft[];
  onChange: (filters: Filters) => void;
};

export function FlightFilters({ filters, aircraft, onChange }: Props) {
  function change(patch: Partial<Filters>) {
    const next = { ...filters, ...patch };
    const empty = !next.from && !next.to && !next.aircraftId && !next.q;
    onChange(empty ? NO_FILTERS : next);
  }

  return (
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
              {aircraft.map((item) => (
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
      {filters !== NO_FILTERS && (
        <button
          type="button"
          className={buttonSecondary}
          onClick={() => onChange(NO_FILTERS)}
        >
          Clear filters
        </button>
      )}
    </div>
  );
}
