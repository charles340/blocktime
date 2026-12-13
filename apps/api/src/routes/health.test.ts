import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { createApp } from '../app';
import type { Database } from '../db/client';
import { testAuth } from '../auth/testing';
import { createTestApp, type TestApp } from '../testing';

let t: TestApp;

beforeAll(async () => {
  // Signed out on purpose: a host's health checks carry no cookie.
  t = await createTestApp({ auth: testAuth });
});

afterAll(() => t.close());

describe('health checks', () => {
  test('GET /api/health answers without a session', async () => {
    const res = await t.send('GET', '/api/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok' });
  });

  test('GET /api/ready reports the database as ok', async () => {
    const res = await t.send('GET', '/api/ready');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok', database: 'ok' });
  });

  test('GET /api/ready is a 503 when the database fails', async () => {
    const broken = {
      execute: () => Promise.reject(new Error('connection refused')),
    } as unknown as Database;
    const res = await createApp({ db: broken }).request('/api/ready');

    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({
      status: 'unavailable',
      database: 'unavailable',
    });
  });

  test('GET /api/ready gives up on a database that does not answer', async () => {
    const hanging = {
      execute: () => new Promise(() => {}),
    } as unknown as Database;
    const started = performance.now();
    const res = await createApp({ db: hanging }).request('/api/ready');

    expect(res.status).toBe(503);
    expect(performance.now() - started).toBeLessThan(5000);
  }, 10_000);

  test('other routes on the same app still need one', async () => {
    const signedOut = await t.send('GET', '/api/aircraft');
    expect(signedOut.status).toBe(401);
  });
});
