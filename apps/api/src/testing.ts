import { createApp, type AppDeps } from './app';
import { openDatabase } from './db/client';

/** An app on a fresh in-memory database, with a small JSON request helper. */
export async function createTestApp(deps: Omit<AppDeps, 'db'> = {}) {
  const db = await openDatabase();
  const app = createApp({ db, ...deps });

  function send(method: string, path: string, body?: unknown) {
    return app.request(path, {
      method,
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  return { app, db, send, close: () => db.$client.close() };
}

export type TestApp = Awaited<ReturnType<typeof createTestApp>>;
