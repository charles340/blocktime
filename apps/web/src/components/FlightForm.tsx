import { useQueryClient } from '@tanstack/react-query';
import { useState, type ComponentProps, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  api,
  type Aircraft,
  type Flight,
  type FlightInput,
} from '../api/client';
import { errorMessage, fieldErrors } from '../api/errors';
import { invalidateLogbook } from '../api/invalidate';
import {
  blockTimes,
  DURATION_FIELDS,
  durationText,
  newValues,
  valuesOf,
  type DurationField,
  type Values,
} from '../flightValues';
import {
  fitToBlock,
  formatDuration,
  FUNCTION_LABELS,
  parseDuration,
} from '../format';
import { useRules } from '../rules';
import { AirportWeather } from './AirportWeather';
import { Field } from './Field';
import { Notice } from './Notice';
import { buttonPrimary, buttonSecondary, card, input, linkButton } from './ui';

const FUNCTIONS = Object.keys(
  FUNCTION_LABELS.easa,
) as Flight['pilotFunction'][];

const AIRPORT_CODE = /^[A-Za-z0-9]{3,4}$/;

const row = 'grid gap-4 sm:grid-cols-2 lg:grid-cols-4';
const whole = { type: 'number', min: 0, max: 99 } as const;
const airport = {
  className: `${input} uppercase`,
  maxLength: 4,
  autoComplete: 'off',
} as const;

type Props = {
  /** The flight being edited. Without it the form logs a new one. */
  flight?: Flight;
  /** An earlier flight to start a new one from. */
  template?: Flight;
  aircraft: Aircraft[];
};

export function FlightForm({ flight, template, aircraft }: Props) {
  const { rules } = useRules();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // What the form opened with. Decimal hours round to six minutes, so an
  // untouched duration is sent back as stored and not as the text reads.
  const [initial] = useState(() =>
    flight ? valuesOf(flight, rules) : newValues(aircraft, template),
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

  const afterSave = {
    onSuccess: async () => {
      await invalidateLogbook(queryClient);
      await navigate('/');
    },
  };
  const create = api.useMutation('post', '/api/flights', afterSave);
  const update = api.useMutation('put', '/api/flights/{id}', afterSave);
  const save = flight ? update : create;

  const serverErrors = fieldErrors(save.error);
  const errors: Record<string, string | undefined> = {
    ...serverErrors,
    off: serverErrors.offBlock,
    on: serverErrors.onBlock,
    ...localErrors,
  };
  const block = blockTimes(values);
  const example = rules === 'faa' ? '1.5' : '1:30';
  const duration = {
    placeholder: example,
    inputMode: 'decimal',
    autoComplete: 'off',
  } as const;

  function set(name: keyof Values, value: string) {
    setValues((current) => ({ ...current, [name]: value }));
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

  const canWorkOutNight =
    block !== null &&
    AIRPORT_CODE.test(values.departure.trim()) &&
    AIRPORT_CODE.test(values.arrival.trim());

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
      approaches: Number(values.approaches || 0),
      holds: Number(values.holds || 0),
      remarks: values.remarks,
    };
    if (flight) {
      update.mutate({ params: { path: { id: flight.id } }, body });
    } else {
      create.mutate({ body });
    }
  }

  /** A labelled input bound to one of the values. */
  function field(
    name: keyof Values,
    label: string,
    { hint, ...props }: ComponentProps<'input'> & { hint?: string } = {},
  ) {
    return (
      <Field label={label} error={errors[name]} hint={hint}>
        {(control) => (
          <input
            {...control}
            className={input}
            value={values[name]}
            onChange={(e) => set(name, e.target.value)}
            {...props}
          />
        )}
      </Field>
    );
  }

  return (
    <form onSubmit={submit} className={`${card} space-y-6 p-5`} noValidate>
      <div className={row}>
        {field('date', 'Date (UTC)', { type: 'date' })}
        {field('off', 'Off block (UTC)', { type: 'time' })}
        {field('on', 'On block (UTC)', {
          type: 'time',
          hint: block
            ? `Block time ${formatDuration(block.minutes, rules)}`
            : undefined,
        })}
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

      <div className={row}>
        <div>
          {field('departure', 'Departure', {
            ...airport,
            hint: 'ICAO code or FAA identifier',
          })}
          <AirportWeather code={values.departure} />
        </div>
        <div>
          {field('arrival', 'Arrival', airport)}
          <AirportWeather code={values.arrival} />
        </div>
        <Field label="Function" error={errors.pilotFunction}>
          {(control) => (
            <select
              {...control}
              className={input}
              value={values.pilotFunction}
              onChange={(e) => set('pilotFunction', e.target.value)}
            >
              {FUNCTIONS.map((value) => (
                <option key={value} value={value}>
                  {FUNCTION_LABELS[rules][value]}
                </option>
              ))}
            </select>
          )}
        </Field>
        {field('picName', 'Name of PIC', { autoComplete: 'off' })}
      </div>

      <div className={row}>
        <div>
          {field('nightMinutes', 'Night', duration)}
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
        {field('ifrMinutes', 'IFR', {
          ...duration,
          hint: 'Flown under IFR (EASA column)',
        })}
        {field('instrumentMinutes', 'Instrument', {
          ...duration,
          hint: 'By reference to instruments (FAA column)',
        })}
        {field('crossCountryMinutes', 'Cross-country', duration)}
      </div>

      <div className={row}>
        {field('landingsDay', 'Day landings', whole)}
        {field('landingsNight', 'Night landings', whole)}
        {field('approaches', 'Approaches', {
          ...whole,
          hint: 'Instrument approaches flown',
        })}
        {field('holds', 'Holds', { ...whole, hint: 'Holding patterns flown' })}
      </div>

      {field('remarks', 'Remarks', { maxLength: 500 })}

      {save.error && Object.keys(serverErrors).length === 0 && (
        <Notice tone="error">{errorMessage(save.error)}</Notice>
      )}

      <div className="flex gap-2">
        <button
          type="submit"
          className={buttonPrimary}
          disabled={save.isPending}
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
