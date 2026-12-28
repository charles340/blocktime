// The columns of a logbook CSV file, in the order they are written. Import
// finds them by these names, so a renamed column needs the old name kept
// readable there.
export const CSV_COLUMNS = {
  date: 'Date',
  registration: 'Registration',
  type: 'Type',
  class: 'Class',
  departure: 'From',
  offBlock: 'Off block (UTC)',
  arrival: 'To',
  onBlock: 'On block (UTC)',
  total: 'Total',
  pilotFunction: 'Function',
  picName: 'PIC',
  nightMinutes: 'Night',
  ifrMinutes: 'IFR',
  instrumentMinutes: 'Instrument',
  crossCountryMinutes: 'Cross-country',
  landingsDay: 'Day landings',
  landingsNight: 'Night landings',
  approaches: 'Approaches',
  holds: 'Holds',
  remarks: 'Remarks',
} as const;

export type CsvColumn = keyof typeof CSV_COLUMNS;
