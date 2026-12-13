import { stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import type { Context } from 'hono';

// Vite puts a content hash in these file names, so they never change.
const HASHED_ASSETS = '/assets/';

async function isFile(path: string) {
  const info = await stat(path).catch(() => null);
  return info?.isFile() ?? false;
}

/**
 * Serves the built web app from a directory. A path that is not a file gets
 * index.html, because the pages are routed in the browser and a reload of
 * /totals has to load the app. A missing file with an extension is a 404,
 * so a stale asset link does not get HTML back.
 */
export function serveWebApp(distDir: string) {
  const root = resolve(distDir);
  const index = resolve(root, 'index.html');

  return async (c: Context) => {
    let pathname: string;
    try {
      pathname = decodeURIComponent(new URL(c.req.url).pathname);
    } catch {
      return c.text('Bad request', 400);
    }

    // The resolved path has to stay inside the directory being served.
    const target = resolve(root, `.${pathname}`);
    if (target !== root && !target.startsWith(root + sep)) {
      return c.text('Not found', 404);
    }

    if (target !== root && (await isFile(target))) {
      return new Response(Bun.file(target), {
        headers: {
          'cache-control': pathname.startsWith(HASHED_ASSETS)
            ? 'public, max-age=31536000, immutable'
            : 'no-cache',
        },
      });
    }
    if (extname(pathname) !== '') return c.text('Not found', 404);

    return new Response(Bun.file(index), {
      headers: { 'cache-control': 'no-cache' },
    });
  };
}
