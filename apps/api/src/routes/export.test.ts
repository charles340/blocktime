import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { createTestApp, type TestApp } from '../testing';

let t: TestApp;

const HEADER =
  'Date,Registration,Type,Class,From,Off block (UTC),To,On block (UTC),Total,' +
  'Function,PIC,Night,IFR,Instrument,Cross-country,Day landings,' +
  'Night landings,Approaches,Holds,Remarks';

beforeAll(async () => {
  t = await createTestApp({ now: () => new Date('2026-06-30T12:00:00Z') });
  await t.send('POST', '/api/aircraft', {
    registration: '9A-DAB',
    type: 'C172',
    class: 'sep',
  });
  await t.send('POST', '/api/aircraft', {
    registration: 'N123AB',
    type: 'PA44',
    class: 'mep',
  });
  // Logged out of order to show the file is sorted by date.
  await t.send('POST', '/api/flights', {
    aircraftId: 2,
    departure: 'KBED',
    arrival: 'KPWM',
    offBlock: '2026-05-20T14:00:00Z',
    onBlock: '2026-05-20T15:12:00Z',
    pilotFunction: 'dual',
    picName: 'Marsh, J.',
    ifrMinutes: 72,
    instrumentMinutes: 36,
    crossCountryMinutes: 72,
    landingsDay: 2,
    approaches: 1,
    holds: 1,
    remarks: '=ILS 11, then the "long" hold',
  });
  await t.send('POST', '/api/flights', {
    aircraftId: 1,
    departure: 'LDZA',
    arrival: 'LDSP',
    offBlock: '2026-05-01T22:40:00Z',
    onBlock: '2026-05-02T00:05:00Z',
    pilotFunction: 'pic',
    picName: 'Self',
    nightMinutes: 85,
    landingsNight: 1,
  });
});

afterAll(() => t.close());

async function exportCsv(query = '') {
  const res = await t.send('GET', `/api/export/flights.csv${query}`);
  const lines = (await res.text()).split('\r\n');
  return { res, lines };
}

describe('CSV export', () => {
  test('is a download named after the day it was made', async () => {
    const { res } = await exportCsv();
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/csv; charset=utf-8');
    expect(res.headers.get('content-disposition')).toBe(
      'attachment; filename="logbook-2026-06-30.csv"',
    );
  });

  test('lists flights oldest first under a header row', async () => {
    const { lines } = await exportCsv();
    expect(lines).toEqual([
      HEADER,
      '2026-05-01,9A-DAB,C172,SEP,LDZA,22:40,LDSP,00:05,1:25,pic,Self,1:25,0:00,0:00,0:00,0,1,0,0,',
      '2026-05-20,N123AB,PA44,MEP,KBED,14:00,KPWM,15:12,1:12,dual,"Marsh, J.",0:00,1:12,0:36,1:12,2,0,1,1,"\'=ILS 11, then the ""long"" hold"',
      '',
    ]);
  });

  test('writes decimal hours under FAA rules', async () => {
    const { lines } = await exportCsv('?rules=faa');
    expect(lines[1]).toContain(',1.4,pic,Self,1.4,0.0,0.0,0.0,');
    expect(lines[2]).toContain(',1.2,dual,"Marsh, J.",0.0,1.2,0.6,1.2,');
  });

  test('takes the same filters as the flight list', async () => {
    const byDate = await exportCsv('?from=2026-05-10');
    expect(byDate.lines).toHaveLength(3);
    expect(byDate.lines[1]).toStartWith('2026-05-20,N123AB');

    const byAircraft = await exportCsv('?aircraftId=1');
    expect(byAircraft.lines).toHaveLength(3);
    expect(byAircraft.lines[1]).toStartWith('2026-05-01,9A-DAB');

    const byText = await exportCsv('?q=marsh');
    expect(byText.lines).toHaveLength(3);
    expect(byText.lines[1]).toStartWith('2026-05-20,N123AB');
  });

  test('is only the header when nothing matches', async () => {
    const { lines } = await exportCsv('?from=2027-01-01');
    expect(lines).toEqual([HEADER, '']);
  });

  test('rejects an unknown rule set', async () => {
    const { res } = await exportCsv('?rules=icao');
    expect(res.status).toBe(400);
  });
});
