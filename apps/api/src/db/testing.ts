import { createServer } from 'node:net';
import { SQL } from 'bun';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { openDatabase, type DatabaseHandle } from './client';

const HOST = '127.0.0.1';
const STOP_TIMEOUT_MS = 500;

function freePort() {
  return new Promise<number>((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, HOST, () => {
      const address = probe.address();
      probe.close(() => {
        if (address && typeof address === 'object') resolve(address.port);
        else reject(new Error('No port assigned'));
      });
    });
  });
}

/**
 * Serves an in-memory PGlite over the Postgres wire protocol, so the code
 * path for a hosted Postgres can be tested without a server installed.
 */
export async function servePostgres() {
  const pglite = await PGlite.create();
  const port = await freePort();
  const server = new PGLiteSocketServer({
    db: pglite,
    host: HOST,
    port,
    maxConnections: 10,
  });
  await server.start();

  return {
    url: `postgres://postgres:postgres@${HOST}:${port}/postgres`,
    async stop() {
      // After a client has disconnected and another has connected, the
      // server closes its sockets but its stop() promise is never settled,
      // so the wait is bounded.
      await Promise.race([server.stop(), Bun.sleep(STOP_TIMEOUT_MS)]);
      await pglite.close();
    },
  };
}

/**
 * Creates a database with a random name on a real Postgres server for one
 * test, and drops it again on close. The URL needs a user that may create
 * databases.
 */
export async function createServerDatabase(serverUrl: string) {
  const name = `blocktime_test_${crypto.randomUUID().replaceAll('-', '')}`;
  const admin = async (statement: string) => {
    const client = new SQL({ url: serverUrl, prepare: false });
    try {
      await client.unsafe(statement);
    } finally {
      await client.close();
    }
  };

  await admin(`create database ${name}`);
  const url = new URL(serverUrl);
  url.pathname = `/${name}`;
  return {
    url: url.toString(),
    // Force, in case a test left a connection open.
    drop: () => admin(`drop database if exists ${name} with (force)`),
  };
}

/**
 * A fresh database for one test, in one of three ways:
 *
 * - TEST_DATABASE_URL set: a new database on that Postgres server.
 * - TEST_POSTGRES_CLIENT set: PGlite behind the Postgres wire protocol, so
 *   the hosted code path runs without a server installed.
 * - neither: PGlite in process.
 */
export async function openTestDatabase(): Promise<DatabaseHandle> {
  const serverUrl = process.env.TEST_DATABASE_URL;
  if (serverUrl) {
    const database = await createServerDatabase(serverUrl);
    const { db, close } = await openDatabase({ url: database.url });
    return {
      db,
      async close() {
        await close();
        await database.drop();
      },
    };
  }

  if (!process.env.TEST_POSTGRES_CLIENT) return openDatabase();

  const server = await servePostgres();
  const { db, close } = await openDatabase({ url: server.url });
  return {
    db,
    async close() {
      await close();
      await server.stop();
    },
  };
}
