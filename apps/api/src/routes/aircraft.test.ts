import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { flights } from '../db/schema';
import { createTestApp, type TestApp } from '../testing';

let t: TestApp;

beforeAll(async () => {
  t = await createTestApp();
});

afterAll(() => t.close());

describe('aircraft', () => {
  test('creates an aircraft and normalises the registration', async () => {
    const res = await t.send('POST', '/api/aircraft', {
      registration: ' 9a-dab ',
      type: 'C172',
      class: 'sep',
    });
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({
      id: 1,
      registration: '9A-DAB',
      type: 'C172',
      class: 'sep',
    });
  });

  test('rejects a duplicate registration', async () => {
    const res = await t.send('POST', '/api/aircraft', {
      registration: '9A-DAB',
      type: 'PA28',
      class: 'sep',
    });
    expect(res.status).toBe(409);
  });

  test('rejects an unknown class with the failing field', async () => {
    const res = await t.send('POST', '/api/aircraft', {
      registration: '9A-DMB',
      type: 'DA42',
      class: 'jet',
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { issues: { path: string }[] };
    expect(body.issues.map((issue) => issue.path)).toEqual(['class']);
  });

  test('lists aircraft ordered by registration', async () => {
    await t.send('POST', '/api/aircraft', {
      registration: '9A-BBB',
      type: 'DA42',
      class: 'mep',
    });
    const res = await t.send('GET', '/api/aircraft');
    const body = (await res.json()) as { registration: string }[];
    expect(body.map((a) => a.registration)).toEqual(['9A-BBB', '9A-DAB']);
  });

  test('updates an aircraft', async () => {
    const res = await t.send('PUT', '/api/aircraft/1', {
      registration: '9A-DAB',
      type: 'C172S',
      class: 'sep',
    });
    expect(res.status).toBe(200);
    expect(((await res.json()) as { type: string }).type).toBe('C172S');
  });

  test('will not rename onto an existing registration', async () => {
    const res = await t.send('PUT', '/api/aircraft/1', {
      registration: '9A-BBB',
      type: 'C172S',
      class: 'sep',
    });
    expect(res.status).toBe(409);
  });

  test('returns 404 when updating a missing aircraft', async () => {
    const res = await t.send('PUT', '/api/aircraft/999', {
      registration: '9A-ZZZ',
      type: 'C152',
      class: 'sep',
    });
    expect(res.status).toBe(404);
  });

  test('refuses to delete an aircraft that has flights', async () => {
    // The local user is the first row in a fresh database.
    await t.db.insert(flights).values({
      ownerId: 1,
      aircraftId: 1,
      departure: 'LDZA',
      arrival: 'LDSP',
      offBlock: new Date('2026-05-01T08:00:00Z'),
      onBlock: new Date('2026-05-01T09:10:00Z'),
      totalMinutes: 70,
      pilotFunction: 'pic',
      picName: 'Self',
    });
    const res = await t.send('DELETE', '/api/aircraft/1');
    expect(res.status).toBe(409);
  });

  test('deletes an unused aircraft', async () => {
    expect((await t.send('DELETE', '/api/aircraft/2')).status).toBe(204);
    expect((await t.send('DELETE', '/api/aircraft/2')).status).toBe(404);
  });
});
