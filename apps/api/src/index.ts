import { createApp } from './app';
import { openDatabase } from './db/client';
import { env } from './env';
import { UPSTREAM_TIMEOUT_MS } from './weather/upstream';

const { db } = await openDatabase(
  env.DATABASE_URL ? { url: env.DATABASE_URL } : { dataDir: env.PGLITE_DIR },
);
const app = createApp({ db });

// Bun serves a default export of this shape and prints the URL itself.
export default {
  port: env.PORT,
  fetch: app.fetch,
  // Bun drops a connection that is silent for 10 seconds by default, which is
  // shorter than a slow weather lookup. Seconds, with some headroom.
  idleTimeout: UPSTREAM_TIMEOUT_MS / 1000 + 10,
};
