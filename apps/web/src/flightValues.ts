// What the flight form holds while it is being filled in. Everything is the
// text of an input, so a half-typed time or an emptied number can be kept.

import type { Aircraft, Flight } from './api/client';
import { formatDuration, formatUtcDate, formatUtcTime } from './format';
import type { Ruleset } from './rules';

export const DURATION_FIELDS = [
  'nightMinutes',
  'ifrMinutes',
  'instrumentMinutes',
  'crossCountryMinutes',
] as const;
export type DurationField = (typeof DURATION_FIELDS)[number];

export type CountField =
  'landingsDay' | 'landingsNight' | 'approaches' | 'holds';

export type Values = {
  date: string;
  off: string;
  on: string;
  aircraftId: string;
  departure: string;
  arrival: string;
  pilotFunction: Flight['pilotFunction'];
  picName: string;
  remarks: string;
} & Record<DurationField | CountField, string>;

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** A time for a form field, which stays empty when there was none. */
export function durationText(minutes: number, rules: Ruleset) {
  return minutes === 0 ? '' : formatDuration(minutes, rules);
}

/**
 * A new flight, empty or with what stays the same from an earlier one. The
 * times, landings and remarks of the earlier flight are not carried over.
 */
export function newValues(aircraft: Aircraft[], template?: Flight): Values {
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
    approaches: '0',
    holds: '0',
    remarks: '',
  };
}

export function valuesOf(flight: Flight, rules: Ruleset): Values {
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
    approaches: String(flight.approaches),
    holds: String(flight.holds),
    remarks: flight.remarks,
  };
}

/**
 * Off and on block as instants. An on-block time at or before the off-block
 * time means the flight ran past midnight UTC.
 */
export function blockTimes(values: Values) {
  if (!values.date || !values.off || !values.on) return null;
  const off = Date.parse(`${values.date}T${values.off}:00Z`);
  let on = Date.parse(`${values.date}T${values.on}:00Z`);
  if (Number.isNaN(off) || Number.isNaN(on)) return null;
  if (on <= off) on += DAY;
  return { off: new Date(off), on: new Date(on), minutes: (on - off) / MINUTE };
}
