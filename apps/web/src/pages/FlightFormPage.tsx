import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import {
  api,
  type Aircraft,
  type Flight,
  type FlightInput,
} from '../api/client';
import { errorMessage, fieldErrors } from '../api/errors';
import { invalidateLogbook } from '../api/invalidate';
import { AirportWeather } from '../components/AirportWeather';
import { Field } from '../components/Field';
import { Notice } from '../components/Notice';
import { PageHeading } from '../components/PageHeading';
import {
  buttonPrimary,
  buttonSecondary,
  card,
  input,
  linkButton,
} from '../components/ui';
import {
  fitToBlock,
  formatDuration,
  formatUtcDate,
  formatUtcTime,
  FUNCTION_LABELS,
  parseDuration,
} from '../format';
import { useRules, type Ruleset } from '../rules';

const FUNCTIONS = Object.keys(
  FUNCTION_LABELS.easa,
) as Flight['pilotFunction'][];

const DURATION_FIELDS = [
  'nightMinutes',
  'ifrMinutes',
  'instrumentMinutes',
  'crossCountryMinutes',
] as const;
type DurationField = (typeof DURATION_FIELDS)[number];

type Values = {
  date: string;
  off: string;
  on: string;
  aircraftId: string;
  departure: string;
  arrival: string;
  pilotFunction: Flight['pilotFunction'];
  picName: string;
  landingsDay: string;
  landingsNight: string;
  remarks: string;
} & Record<DurationField, string>;

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

function durationText(minutes: number, rules: Ruleset) {
  return minutes === 0 ? '' : formatDuration(minutes, rules);
}

function initialValues(
  flight: Flight | undefined,
  aircraft: Aircraft[],
  rules: Ruleset,
  template?: Flight,
): Values {
  if (!flight) {
    // A new flight, empty or with what stays the same from an earlier one.
    return {
      date: formatUtcDate(new Date().toISOString()),
      off: '',
      on: '',
      aircraftId: String(template?.aircraft.id ?? aircraft[0]?.id ?? ''),
      departure: template?.departure ?? '',
      arrival: template?.arrival ?? '',
      pilotFunction: template?.pilotFunction ?? 'pic',
      picName: template?.picName ?? 'Self',
      nightMinutes: '',
      ifrMinutes: '',
      instrumentMinutes: '',
      crossCountryMinutes: '',
      landingsDay: '1',
      landingsNight: '0',
      remarks: '',
    };
  }
  return {
    date: formatUtcDate(flight.offBlock),
    off: formatUtcTime(flight.offBlock),
    on: formatUtcTime(flight.onBlock),
    aircraftId: String(flight.aircraft.id),
    departure: flight.departure,
    arrival: flight.arrival,
    pilotFunction: flight.pilotFunction,
    picName: flight.picName,
    nightMinutes: durationText(flight.nightMinutes, rules),
    ifrMinutes: durationText(flight.ifrMinutes, rules),
    instrumentMinutes: durationText(flight.instrumentMinutes, rules),
    crossCountryMinutes: durationText(flight.crossCountryMinutes, rules),
    landingsDay: String(flight.landingsDay),
    landingsNight: String(flight.landingsNight),
    remarks: flight.remarks,
  };
}

/**
 * Off and on block as instants. An on-block time at or before the off-block
 * time means the flight ran past midnight UTC.
 */
function blockTimes(values: Values) {
  if (!values.date || !values.off || !values.on) return null;
  const off = Date.parse(`${values.date}T${values.off}:00Z`);
  let on = Date.parse(`${values.date}T${values.on}:00Z`);
  if (Number.isNaN(off) || Number.isNaN(on)) return null;
  if (on <= off) on += DAY;
  return { off: new Date(off), on: new Date(on), minutes: (on - off) / MINUTE };
}

type FormProps = {
  flight?: Flight;
  /** An earlier flight to start a new one from. */
  template?: Flight;
  aircraft: Aircraft[];
};

function FlightForm({ flight, template, aircraft }: FormProps) {
  const { rules } = useRules();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // What the form opened with. Decimal hours round to six minutes, so an
  // untouched duration is sent back as stored and not as the text reads.
  const [initial] = useState(() =>
    initialValues(flight, aircraft, rules, template),
  );
  const [values, setValues] = useState(initial);
  const [localErrors, setLocalErrors] = useState<Record<string, string>>({});
  // The night time last worked out from the route, kept exact in minutes for
  // the same reason as the initial values.
  const [routeNight, setRouteNight] = useState<{
    text: string;
    minutes: number;
  } | null>(null);
  const nightLookup = api.useMutation('get', '/api/night', {
    onSuccess: ({ nightMinutes, landingAtNight }) => {
      const text = durationText(nightMinutes, rules);
      setRouteNight({ text, minutes: nightMinutes });
      setValues((current) => {
        const next = { ...current, nightMinutes: text };
        const landings =
          Number(current.landingsDay || 0) + Number(current.landingsNight || 0);
        // With a single landing it is clear which column it belongs in.
        if (landings === 1) {
          next.landingsDay = landingAtNight ? '0' : '1';
          next.landingsNight = landingAtNight ? '1' : '0';
        }
        return next;
      });
    },
  });

  const options = {
    onSuccess: async () => {
      await invalidateLogbook(queryClient);
      await navigate('/');
    },
  };
  const create = api.useMutation('post', '/api/flights', options);
  const update = api.useMutation('put', '/api/flights/{id}', options);
  const active = flight ? update : create;

  const serverErrors = fieldErrors(active.error);
  const errors: Record<string, string | undefined> = {
    ...serverErrors,
    off: serverErrors.offBlock,
    on: serverErrors.onBlock,
    ...localErrors,
  };
  const block = blockTimes(values);
  const example = rules === 'faa' ? '1.5' : '1:30';

  function set<K extends keyof Values>(key: K, value: Values[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  function minutesFor(field: DurationField) {
    if (
      field === 'nightMinutes' &&
      routeNight &&
      values.nightMinutes === routeNight.text
    ) {
      return routeNight.minutes;
    }
    if (flight && values[field] === initial[field]) return flight[field];
    return parseDuration(values[field]);
  }

  const airportCode = /^[A-Za-z0-9]{3,4}$/;
  const canWorkOutNight =
    block !== null &&
    airportCode.test(values.departure.trim()) &&
    airportCode.test(values.arrival.trim());

  function workOutNight() {
    if (!block) return;
    nightLookup.mutate({
      params: {
        query: {
          departure: values.departure.trim(),
          arrival: values.arrival.trim(),
          offBlock: block.off.toISOString(),
          onBlock: block.on.toISOString(),
          rules,
        },
      },
    });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const problems: Record<string, string> = {};
    if (!values.date) problems.date = 'Pick the date of the flight';
    if (!values.off) problems.off = 'Enter the off-block time';
    if (!values.on) problems.on = 'Enter the on-block time';
    if (!values.aircraftId) problems.aircraftId = 'Pick an aircraft';

    const durations = {} as Record<DurationField, number>;
    for (const field of DURATION_FIELDS) {
      const minutes = minutesFor(field);
      if (minutes === null) {
        problems[field] = `Use a time such as ${example}`;
      } else {
        durations[field] = block ? fitToBlock(minutes, block.minutes) : minutes;
      }
    }

    setLocalErrors(problems);
    if (Object.keys(problems).length > 0 || !block) return;

    const body: FlightInput = {
      aircraftId: Number(values.aircraftId),
      departure: values.departure,
      arrival: values.arrival,
      offBlock: block.off.toISOString(),
      onBlock: block.on.toISOString(),
      pilotFunction: values.pilotFunction,
      picName: values.picName,
      ...durations,
      landingsDay: Number(values.landingsDay || 0),
      landingsNight: Number(values.landingsNight || 0),
      // The form has no fields for these yet, so an edit keeps what is stored.
      approaches: flight?.approaches ?? 0,
      holds: flight?.holds ?? 0,
      remarks: values.remarks,
    };
    if (flight) {
      update.mutate({ params: { path: { id: flight.id } }, body });
    } else {
      create.mutate({ body });
    }
  }

  const duration = (field: DurationField, label: string, hint?: string) => (
    <Field label={label} error={errors[field]} hint={hint}>
      {(control) => (
        <input
          {...control}
          className={input}
          value={values[field]}
          onChange={(e) => set(field, e.target.value)}
          placeholder={example}
          inputMode="decimal"
          autoComplete="off"
        />
      )}
    </Field>
  );

  return (
    <form onSubmit={submit} className={`${card} space-y-6 p-5`} noValidate>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Date (UTC)" error={errors.date}>
          {(control) => (
            <input
              {...control}
              type="date"
              className={input}
              value={values.date}
              onChange={(e) => set('date', e.target.value)}
            />
          )}
        </Field>
        <Field label="Off block (UTC)" error={errors.off}>
          {(control) => (
            <input
              {...control}
              type="time"
              className={input}
              value={values.off}
              onChange={(e) => set('off', e.target.value)}
            />
          )}
        </Field>
        <Field
          label="On block (UTC)"
          error={errors.on}
          hint={
            block
              ? `Block time ${formatDuration(block.minutes, rules)}`
              : undefined
          }
        >
          {(control) => (
            <input
              {...control}
              type="time"
              className={input}
              value={values.on}
              onChange={(e) => set('on', e.target.value)}
            />
          )}
        </Field>
        <Field label="Aircraft" error={errors.aircraftId}>
          {(control) => (
            <select
              {...control}
              className={input}
              value={values.aircraftId}
              onChange={(e) => set('aircraftId', e.target.value)}
            >
              {aircraft.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.registration} ({item.type})
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <Field
            label="Departure"
            error={errors.departure}
            hint="ICAO code or FAA identifier"
          >
            {(control) => (
              <input
                {...control}
                className={`${input} uppercase`}
                value={values.departure}
                onChange={(e) => set('departure', e.target.value)}
                maxLength={4}
                autoComplete="off"
              />
            )}
          </Field>
          <AirportWeather code={values.departure} />
        </div>
        <div>
          <Field label="Arrival" error={errors.arrival}>
            {(control) => (
              <input
                {...control}
                className={`${input} uppercase`}
                value={values.arrival}
                onChange={(e) => set('arrival', e.target.value)}
                maxLength={4}
                autoComplete="off"
              />
            )}
          </Field>
          <AirportWeather code={values.arrival} />
        </div>
        <Field label="Function" error={errors.pilotFunction}>
          {(control) => (
            <select
              {...control}
              className={input}
              value={values.pilotFunction}
              onChange={(e) =>
                set('pilotFunction', e.target.value as Flight['pilotFunction'])
              }
            >
              {FUNCTIONS.map((value) => (
                <option key={value} value={value}>
                  {FUNCTION_LABELS[rules][value]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Name of PIC" error={errors.picName}>
          {(control) => (
            <input
              {...control}
              className={input}
              value={values.picName}
              onChange={(e) => set('picName', e.target.value)}
              autoComplete="off"
            />
          )}
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          {duration('nightMinutes', 'Night')}
          <button
            type="button"
            className={`${linkButton} mt-1 disabled:no-underline disabled:opacity-50`}
            disabled={!canWorkOutNight || nightLookup.isPending}
            onClick={workOutNight}
          >
            {nightLookup.isPending
              ? 'Working out...'
              : 'Work out from the route'}
          </button>
          {nightLookup.isError && (
            <p className="mt-1 text-xs text-danger">
              {errorMessage(nightLookup.error)}
            </p>
          )}
          {nightLookup.isSuccess && (
            <p className="mt-1 text-xs text-ink-faint">
              {nightLookup.data.landingAtNight
                ? 'The landing was at night'
                : 'The landing was by day'}
              {rules === 'faa' ? ' for passenger currency.' : '.'}
            </p>
          )}
        </div>
        {duration('ifrMinutes', 'IFR', 'Flown under IFR (EASA column)')}
        {duration(
          'instrumentMinutes',
          'Instrument',
          'By reference to instruments (FAA column)',
        )}
        {duration('crossCountryMinutes', 'Cross-country')}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Day landings" error={errors.landingsDay}>
          {(control) => (
            <input
              {...control}
              type="number"
              min={0}
              max={99}
              className={input}
              value={values.landingsDay}
              onChange={(e) => set('landingsDay', e.target.value)}
            />
          )}
        </Field>
        <Field label="Night landings" error={errors.landingsNight}>
          {(control) => (
            <input
              {...control}
              type="number"
              min={0}
              max={99}
              className={input}
              value={values.landingsNight}
              onChange={(e) => set('landingsNight', e.target.value)}
            />
          )}
        </Field>
        <div className="sm:col-span-2">
          <Field label="Remarks" error={errors.remarks}>
            {(control) => (
              <input
                {...control}
                className={input}
                value={values.remarks}
                onChange={(e) => set('remarks', e.target.value)}
                maxLength={500}
              />
            )}
          </Field>
        </div>
      </div>

      {active.error && Object.keys(serverErrors).length === 0 && (
        <Notice tone="error">{errorMessage(active.error)}</Notice>
      )}

      <div className="flex gap-2">
        <button
          type="submit"
          className={buttonPrimary}
          disabled={active.isPending}
        >
          {flight ? 'Save changes' : 'Log flight'}
        </button>
        <Link to="/" className={buttonSecondary}>
          Cancel
        </Link>
      </div>
    </form>
  );
}

export function FlightFormPage() {
  const { id } = useParams();
  const [search] = useSearchParams();
  const editing = id !== undefined;
  // Log again: a new flight that starts from the one with this id.
  const from = editing ? null : search.get('from');
  const sourceId = editing ? id : from;

  const aircraft = api.useQuery('get', '/api/aircraft');
  const flight = api.useQuery(
    'get',
    '/api/flights/{id}',
    { params: { path: { id: Number(sourceId) } } },
    // Read once: a refetch must not replace what is being typed.
    { enabled: sourceId !== null, staleTime: Infinity, gcTime: 0 },
  );

  const title = editing ? 'Edit flight' : 'Log a flight';

  if (aircraft.isError || (sourceId !== null && flight.isError)) {
    return (
      <>
        <PageHeading title={title} />
        <Notice tone="error">
          {errorMessage(aircraft.error ?? flight.error)}
        </Notice>
      </>
    );
  }
  if (aircraft.isPending || (sourceId !== null && flight.isPending)) {
    return (
      <>
        <PageHeading title={title} />
        <Notice>Loading...</Notice>
      </>
    );
  }
  if (aircraft.data.length === 0) {
    return (
      <>
        <PageHeading title={title} />
        <Notice>
          A flight needs an aircraft.{' '}
          <Link to="/aircraft" className="text-link underline">
            Add one first
          </Link>
          .
        </Notice>
      </>
    );
  }

  return (
    <>
      <PageHeading title={title} />
      <FlightForm
        key={`${editing ? 'edit' : 'new'}-${flight.data?.id ?? ''}`}
        flight={editing ? flight.data : undefined}
        template={editing ? undefined : flight.data}
        aircraft={aircraft.data}
      />
    </>
  );
}
