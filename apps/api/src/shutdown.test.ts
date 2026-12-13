import { describe, expect, test } from 'bun:test';
import { gracefulShutdown } from './shutdown';

function recorder() {
  const events: string[] = [];
  return {
    events,
    exit: (code: number) => void events.push(`exit ${code}`),
    log: () => {},
  };
}

describe('gracefulShutdown', () => {
  test('stops the server, then closes the database, then exits cleanly', async () => {
    const { events, exit, log } = recorder();
    const handle = gracefulShutdown({
      server: {
        stop: async () => {
          await Bun.sleep(20);
          events.push('server stopped');
        },
      },
      close: async () => void events.push('database closed'),
      exit,
      log,
    });

    await handle('SIGTERM');
    expect(events).toEqual(['server stopped', 'database closed', 'exit 0']);
  });

  test('a second signal does not start a second shutdown', async () => {
    const { events, exit, log } = recorder();
    let stops = 0;
    const handle = gracefulShutdown({
      server: { stop: async () => void stops++ },
      close: async () => {},
      exit,
      log,
    });

    await Promise.all([handle('SIGTERM'), handle('SIGINT')]);
    expect(stops).toBe(1);
    expect(events).toEqual(['exit 0']);
  });

  test('exits with an error when requests outlast the grace period', async () => {
    const { events, exit, log } = recorder();
    const handle = gracefulShutdown({
      server: { stop: () => Bun.sleep(200) },
      close: async () => {},
      graceMs: 30,
      exit,
      log,
    });

    await handle('SIGTERM');
    expect(events[0]).toBe('exit 1');
  });

  test('exits with an error when the database does not close', async () => {
    const { events, exit, log } = recorder();
    const errors = console.error;
    console.error = () => {};
    try {
      const handle = gracefulShutdown({
        server: { stop: async () => {} },
        close: async () => {
          throw new Error('connection lost');
        },
        exit,
        log,
      });
      await handle('SIGTERM');
    } finally {
      console.error = errors;
    }
    expect(events).toEqual(['exit 1']);
  });

  test('a request already running on a real server gets its answer', async () => {
    const { events, exit, log } = recorder();
    const server = Bun.serve({
      port: 0,
      async fetch() {
        await Bun.sleep(150);
        return new Response('done');
      },
    });
    const handle = gracefulShutdown({
      server: { stop: () => server.stop() },
      close: async () => void events.push('database closed'),
      exit,
      log,
    });

    const pending = fetch(server.url);
    await Bun.sleep(30);
    const stopping = handle('SIGTERM');
    const res = await pending;
    expect(await res.text()).toBe('done');

    await stopping;
    expect(events).toEqual(['database closed', 'exit 0']);
    await expect(fetch(server.url)).rejects.toThrow();
  });
});
