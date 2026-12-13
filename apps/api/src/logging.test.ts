import { describe, expect, test } from 'bun:test';
import { createApp } from './app';
import type { Database } from './db/client';
import { createTestApp } from './testing';

async function logged(paths: string[]) {
  const lines: string[] = [];
  const t = await createTestApp({ log: (line) => lines.push(line) });
  try {
    for (const path of paths) await t.app.request(path);
  } finally {
    await t.close();
  }
  return lines;
}

describe('request log', () => {
  test('writes method, path, status and duration', async () => {
    const lines = await logged(['/api/aircraft', '/api/nope']);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatch(/^GET \/api\/aircraft 200 \d+ms$/);
    expect(lines[1]).toMatch(/^GET \/api\/nope 404 \d+ms$/);
  });

  test('leaves out the query string', async () => {
    const lines = await logged([
      '/api/auth/github/callback?code=secret-code&state=secret-state',
    ]);
    expect(lines).toHaveLength(1);
    expect(lines[0]).not.toContain('secret');
  });

  test('passing health checks are not logged', async () => {
    expect(await logged(['/api/health', '/api/ready'])).toEqual([]);
  });

  test('a failing readiness check is logged', async () => {
    const lines: string[] = [];
    const broken = {
      execute: () => Promise.reject(new Error('down')),
    } as unknown as Database;
    await createApp({ db: broken, log: (line) => lines.push(line) }).request(
      '/api/ready',
    );
    expect(lines).toEqual([expect.stringMatching(/^GET \/api\/ready 503 /)]);
  });
});
