// Writes openapi.json from the route definitions. The web client generates
// its types from that file, so run this after changing a route or schema.
import { createApp } from '../src/app';
import type { Database } from '../src/db/client';
import { openApiInfo } from '../src/openapi';

// Building the document only reads route definitions. No handler runs, so
// the database is never touched and a placeholder is enough.
const app = createApp({ db: {} as Database });
const document = app.getOpenAPI31Document(openApiInfo);

const target = new URL('../openapi.json', import.meta.url);
await Bun.write(target, JSON.stringify(document, null, 2) + '\n');
console.log(
  `wrote ${Object.keys(document.paths ?? {}).length} paths to openapi.json`,
);
