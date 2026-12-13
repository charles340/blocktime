import { createMiddleware } from 'hono/factory';

// Hosts poll these every few seconds. Only a failing check is worth a line.
const QUIET_WHEN_OK = new Set(['/api/health', '/api/ready']);

/**
 * Writes one line per request: method, path, status and time taken. The
 * query string is left out, because the sign-in callback carries the
 * provider's one-time code and state in it.
 */
export function requestLog(write: (line: string) => void) {
  return createMiddleware(async (c, next) => {
    const started = performance.now();
    await next();
    const path = new URL(c.req.url).pathname;
    if (QUIET_WHEN_OK.has(path) && c.res.status < 400) return;
    const ms = Math.round(performance.now() - started);
    write(`${c.req.method} ${path} ${c.res.status} ${ms}ms`);
  });
}
