import { createApp } from './app';
import { openDatabase } from './db/client';
import { env } from './env';

const db = await openDatabase(env.PGLITE_DIR);
const app = createApp({ db });

// Bun serves a default export of this shape and prints the URL itself.
export default { port: env.PORT, fetch: app.fetch };
