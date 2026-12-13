import { describe, expect, test } from 'bun:test';
import { Hono } from 'hono';
import { rateLimit } from './rate-limit';

function setup() {
  let time = 0;
  const app = new Hono();
  app.use(
    '*',
    rateLimit({
      limit: 2,
      windowMs: 60_000,
      key: (c) => c.req.header('x-pilot') ?? '',
      now: () => time,
    }),
  );
  app.get('/', (c) => c.text('ok'));
  const get = (pilot: string) =>
    app.request('/', { headers: { 'x-pilot': pilot } });
  return { get, wait: (ms: number) => (time += ms) };
}

describe('rateLimit', () => {
  test('answers 429 past the limit, saying when to try again', async () => {
    const { get, wait } = setup();
    expect((await get('a')).status).toBe(200);
    wait(15_000);
    expect((await get('a')).status).toBe(200);

    const refused = await get('a');
    expect(refused.status).toBe(429);
    expect(refused.headers.get('retry-after')).toBe('45');
    expect(await refused.json()).toEqual({
      error: 'Too many requests. Try again in 45 seconds.',
    });
  });

  test('counts each key on its own', async () => {
    const { get } = setup();
    await get('a');
    await get('a');
    expect((await get('a')).status).toBe(429);
    expect((await get('b')).status).toBe(200);
  });

  test('starts again when the window ends', async () => {
    const { get, wait } = setup();
    await get('a');
    await get('a');
    expect((await get('a')).status).toBe(429);
    wait(60_000);
    expect((await get('a')).status).toBe(200);
  });
});
