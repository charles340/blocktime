import { api, type PeriodTotals } from '../api/client';
import { errorMessage } from '../api/errors';
import { CurrencySection } from '../components/CurrencySection';
import { Notice } from '../components/Notice';
import { PageHeading } from '../components/PageHeading';
import {
  card,
  numericCell,
  numericHead,
  tableCell,
  tableHead,
} from '../components/ui';
import { formatDuration, FUNCTION_LABELS } from '../format';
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
                  <td className={numericCell}>
                    {row.value(last90Days, rules)}
                  </td>
                  <td className={numericCell}>
                    {row.value(last12Months, rules)}
                  </td>
                  <td className={`${numericCell} font-medium`}>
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
                    <td className={numericCell}>{row.flights}</td>
                    <td className={numericCell}>
                      {formatDuration(row.totalMinutes, rules)}
                    </td>
                    <td className={numericCell}>
                      {formatDuration(row.picMinutes, rules)}
                    </td>
                    <td className={numericCell}>{row.lastFlown}</td>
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
