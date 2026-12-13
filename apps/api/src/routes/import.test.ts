import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { createTestApp, type TestApp } from '../testing';

// The header Export CSV wrote before it had the Approaches and Holds columns.
// The tests use it to show such files still import.
const HEADER =
  'Date,Registration,Type,Class,From,Off block (UTC),To,On block (UTC),Total,' +
  'Function,PIC,Night,IFR,Instrument,Cross-country,Day landings,' +
  'Night landings,Remarks';

let t: TestApp;

beforeEach(async () => {
  t = await createTestApp();
});

afterEach(() => t.close());

function importCsv(text: string) {
  return t.app.request('/api/import/flights.csv', {
    method: 'POST',
    headers: { 'content-type': 'text/csv' },
    body: text,
  });
}

async function logbook() {
  const res = await t.send('GET', '/api/flights');
  return (await res.json()) as Record<string, unknown>[];
}

async function seed() {
  await t.send('POST', '/api/aircraft', {
    registration: '9A-DAB',
    type: 'C172',
    class: 'sep',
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
    crossCountryMinutes: 85,
    landingsNight: 1,
    remarks: '-ve climb, "long" taxi, then home',
  });
  await t.send('POST', '/api/flights', {
    aircraftId: 1,
    departure: 'LDSP',
    arrival: 'LDZA',
    offBlock: '2026-05-03T08:00:00Z',
    onBlock: '2026-05-03T08:09:00Z',
    pilotFunction: 'dual',
    picName: 'Horvat, A.',
    instrumentMinutes: 9,
    landingsDay: 1,
    approaches: 1,
    holds: 1,
  });
}

/** The fields that should survive a round trip, without ids. */
const comparable = (flights: Record<string, unknown>[]) =>
  flights.map(({ id: _id, aircraft, ...rest }) => ({
    ...rest,
    aircraft: { ...(aircraft as object), id: undefined },
  }));

describe('importing a file from Export CSV', () => {
  test('an EASA file brings back every flight as it was', async () => {
    await seed();
    const before = await logbook();
    const file = await (await t.send('GET', '/api/export/flights.csv')).text();
    await t.send('DELETE', '/api/account');

    const res = await importCsv(file);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      imported: 2,
      skipped: 0,
      aircraftAdded: 1,
    });
    expect(comparable(await logbook())).toEqual(comparable(before));
  });

  test('an FAA file keeps parts of a flight within its block time', async () => {
    await seed();
    const file = await (
      await t.send('GET', '/api/export/flights.csv?rules=faa')
    ).text();
    await t.send('DELETE', '/api/account');

    expect((await importCsv(file)).status).toBe(200);
    const short = (await logbook()).find((f) => f.departure === 'LDSP')!;
    // 9 minutes is written as 0.2 hours, which reads back as 12.
    expect(short.totalMinutes).toBe(9);
    expect(short.instrumentMinutes).toBe(9);
  });

  test('a file without approaches and holds reads them as none', async () => {
    const res = await importCsv(
      [
        HEADER,
        '2026-05-01,9A-DAB,C172,SEP,LDZA,08:00,LDSP,09:00,1:00,pic,Self,,,,,1,,',
      ].join('\r\n'),
    );
    expect(res.status).toBe(200);
    expect(await logbook()).toMatchObject([
      { landingsDay: 1, approaches: 0, holds: 0 },
    ]);
  });

  test('importing the same file again skips every flight', async () => {
    await seed();
    const file = await (await t.send('GET', '/api/export/flights.csv')).text();

    const res = await importCsv(file);
    expect(await res.json()).toEqual({
      imported: 0,
      skipped: 2,
      aircraftAdded: 0,
    });
    expect(await logbook()).toHaveLength(2);
  });
});

describe('a file with problems', () => {
  test('names the row and column of each, and saves nothing', async () => {
    const res = await importCsv(
      [
        HEADER,
        '2026-05-01,9A-DAB,C172,SEP,LDZA,08:00,LDSP,09:00,1:00,pic,Self,,,,,1,,',
        '2026-05-02,9A-DAB,C172,SEP,LDSP,8am,LDZA,09:00,1:00,pic,Self,,,,,1,,',
        '2026-05-03,9A-DAB,C172,SEP,LDZA,08:00,LDSP,09:00,1:00,pilot,Self,,,,,one,,',
      ].join('\r\n'),
    );

    expect(res.status).toBe(400);
    const body = (await res.json()) as {
      error: string;
      issues: { path: string }[];
    };
    expect(body.error).toBe(
      'Found 3 problems in the file, so nothing was imported.',
    );
    expect(body.issues.map((issue) => issue.path)).toEqual([
      'row 3, Off block (UTC)',
      'row 4, Day landings',
      'row 4, Function',
    ]);
    expect(await logbook()).toEqual([]);
  });

  test('a file without the needed columns is refused', async () => {
    const res = await importCsv('Date,Route\r\n2026-05-01,LDZA-LDSP\r\n');
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toContain(
      'The file has no Registration, Type, Class',
    );
  });

  test('an empty file is refused', async () => {
    const res = await importCsv('');
    expect(res.status).toBe(400);
  });
});

test('an import may be larger than other requests', async () => {
  const row =
    '2026-05-01,9A-DAB,C172,SEP,LDZA,08:00,LDSP,09:00,1:00,pic,Self,,,,,1,,' +
    'x'.repeat(600);
  // Over the 64 KiB limit for other requests, and every row fails on the
  // long remarks, which shows the body was read.
  const file = [HEADER, ...Array(200).fill(row)].join('\r\n');
  const res = await importCsv(file);
  expect(res.status).toBe(400);
  expect(((await res.json()) as { issues: unknown[] }).issues).toHaveLength(50);
});
