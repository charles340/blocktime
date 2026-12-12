import { createApp, type AppDeps } from './app';
import { openTestDatabase } from './db/testing';

/** An app on a fresh database, with a small JSON request helper. */
export async function createTestApp(deps: Omit<AppDeps, 'db'> = {}) {
  const { db, close } = await openTestDatabase();
  const app = createApp({ db, ...deps });

  function send(method: string, path: string, body?: unknown) {
    return app.request(path, {
      method,
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  return { app, db, send, close };
}

export type TestApp = Awaited<ReturnType<typeof createTestApp>>;
