import { createApp } from './app';
import { env } from './env';

const app = createApp();

// Bun serves a default export of this shape and prints the URL itself.
export default { port: env.PORT, fetch: app.fetch };
