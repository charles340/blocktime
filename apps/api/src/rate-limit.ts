import type { Context, MiddlewareHandler } from 'hono';

type Window = { count: number; resetAt: number };

type Options = {
  /** Requests allowed for one key in each window. */
  limit: number;
  windowMs: number;
  /** What the requests are counted by, such as the signed-in pilot. */
  key: (c: Context) => string;
  now?: () => number;
};

// Past this many keys, windows that have ended are dropped on the next
// request, so memory stays bounded however many pilots come and go.
const SWEEP_AT = 10_000;

/**
 * Allows a fixed number of requests per key in each window and answers 429
 * after that, with Retry-After in seconds. Counts are kept in memory, which
 * suits the single container this is hosted as. With several, each would
 * count on its own.
 */
export function rateLimit({
  limit,
  windowMs,
  key,
  now = Date.now,
}: Options): MiddlewareHandler {
  const windows = new Map<string, Window>();

  return async (c, next) => {
    const time = now();
    if (windows.size >= SWEEP_AT) {
      for (const [k, w] of windows) if (w.resetAt <= time) windows.delete(k);
    }

    const id = key(c);
    let window = windows.get(id);
    if (!window || window.resetAt <= time) {
      window = { count: 0, resetAt: time + windowMs };
      windows.set(id, window);
    }
    window.count += 1;

    if (window.count > limit) {
      const seconds = Math.ceil((window.resetAt - time) / 1000);
      c.header('retry-after', String(seconds));
      return c.json(
        { error: `Too many requests. Try again in ${seconds} seconds.` },
        429,
      );
    }
    await next();
  };
}
