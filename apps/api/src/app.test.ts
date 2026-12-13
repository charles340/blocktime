import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { createTestApp, type TestApp } from './testing';

let t: TestApp;

beforeAll(async () => {
  t = await createTestApp();
});

afterAll(() => t.close());

describe('app', () => {
  test('GET /api/health reports ok', async () => {
    const res = await t.send('GET', '/api/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok' });
  });

  test('unknown paths get a JSON 404', async () => {
    const res = await t.send('GET', '/api/nope');
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'Not found' });
  });

  test('responses limit what a page may load and who may frame it', async () => {
    const res = await t.send('GET', '/api/health');
    const policy = res.headers.get('content-security-policy') ?? '';

    expect(policy).toContain("default-src 'self'");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('x-frame-options')).toBe('SAMEORIGIN');
  });

  test('the referrer policy keeps the Origin header on form posts', async () => {
    const res = await t.send('GET', '/api/health');
    expect(res.headers.get('referrer-policy')).toBe('same-origin');
  });
});
