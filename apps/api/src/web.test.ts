import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTestApp } from './testing';

let dist: string;
let outside: string;

beforeAll(async () => {
  const root = await mkdtemp(join(tmpdir(), 'blocktime-web-'));
  outside = root;
  dist = join(root, 'dist');
  await mkdir(join(dist, 'assets'), { recursive: true });
  await writeFile(
    join(dist, 'index.html'),
    '<!doctype html><title>Blocktime</title>',
  );
  await writeFile(
    join(dist, 'favicon.svg'),
    '<svg xmlns="http://www.w3.org/2000/svg"/>',
  );
  await writeFile(join(dist, 'assets', 'index-abc123.js'), 'console.log(1);');
  await writeFile(join(root, 'secret.txt'), 'not part of the site');
});

afterAll(async () => {
  await rm(outside, { recursive: true, force: true });
});

describe('with a built web app', () => {
  test('the root path gets index.html', async () => {
    const { app, close } = await createTestApp({ webDist: dist });
    const res = await app.request('/');

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');
    expect(res.headers.get('cache-control')).toBe('no-cache');
    expect(await res.text()).toContain('Blocktime');
    await close();
  });

  test('a page route gets index.html so a reload works', async () => {
    const { app, close } = await createTestApp({ webDist: dist });

    for (const path of ['/totals', '/flights/new', '/flights/12/edit']) {
      const res = await app.request(path);
      expect(res.status).toBe(200);
      expect(await res.text()).toContain('Blocktime');
    }
    await close();
  });

  test('a hashed asset is served and may be cached for a year', async () => {
    const { app, close } = await createTestApp({ webDist: dist });
    const res = await app.request('/assets/index-abc123.js');

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('javascript');
    expect(res.headers.get('cache-control')).toBe(
      'public, max-age=31536000, immutable',
    );
    expect(await res.text()).toBe('console.log(1);');
    await close();
  });

  test('a file outside assets is revalidated on each load', async () => {
    const { app, close } = await createTestApp({ webDist: dist });
    const res = await app.request('/favicon.svg');

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-cache');
    await close();
  });

  test('a missing asset is a 404, not the app page', async () => {
    const { app, close } = await createTestApp({ webDist: dist });
    const res = await app.request('/assets/index-old999.js');

    expect(res.status).toBe(404);
    await close();
  });

  test('a path that climbs out of the directory is refused', async () => {
    const { app, close } = await createTestApp({ webDist: dist });

    for (const path of [
      '/..%2fsecret.txt',
      '/%2e%2e/secret.txt',
      '/assets/..%2f..%2fsecret.txt',
    ]) {
      const res = await app.request(path);
      expect(res.status).toBe(404);
      expect(await res.text()).not.toContain('not part of the site');
    }
    await close();
  });

  test('an unknown API path stays a JSON 404', async () => {
    const { app, close } = await createTestApp({ webDist: dist });
    const res = await app.request('/api/nope');

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'Not found' });
    await close();
  });

  test('a POST to a page path is not answered with the app', async () => {
    const { app, close } = await createTestApp({ webDist: dist });
    const res = await app.request('/totals', { method: 'POST' });

    expect(res.status).toBe(404);
    await close();
  });
});

describe('without a built web app', () => {
  test('a page path is a JSON 404', async () => {
    const { app, close } = await createTestApp();
    const res = await app.request('/totals');

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'Not found' });
    await close();
  });
});
