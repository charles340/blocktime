import type { FlightCategory } from '../api/client';

// The colours pilots know from weather charts.
const STYLES: Record<FlightCategory, string> = {
  VFR: 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300',
  MVFR: 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300',
  IFR: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300',
  LIFR: 'bg-fuchsia-100 text-fuchsia-800 dark:bg-fuchsia-950 dark:text-fuchsia-300',
};

const NAMES: Record<FlightCategory, string> = {
  VFR: 'Visual flight rules',
  MVFR: 'Marginal visual flight rules',
  IFR: 'Instrument flight rules',
  LIFR: 'Low instrument flight rules',
};

export function CategoryBadge({ category }: { category: FlightCategory }) {
  return (
    <abbr
      title={NAMES[category]}
      className={`rounded px-1.5 py-0.5 text-xs font-semibold no-underline ${STYLES[category]}`}
    >
      {category}
    </abbr>
  );
}
