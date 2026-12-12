import { createServer } from 'node:net';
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
 * A fresh database for one test. With TEST_POSTGRES_CLIENT set it is reached
 * through the Postgres client, as in a hosted deployment; otherwise PGlite
 * is used in process.
 */
export async function openTestDatabase(): Promise<DatabaseHandle> {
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
