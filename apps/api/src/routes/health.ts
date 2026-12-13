import { createRoute, z } from '@hono/zod-openapi';
import { sql } from 'drizzle-orm';
import type { Database } from '../db/client';
import { createRouter, json } from '../http';

/** A database that has not answered by then counts as down. */
export const READY_TIMEOUT_MS = 3000;

const health = createRoute({
  method: 'get',
  path: '/health',
  tags: ['meta'],
  description:
    'Answers while the process runs, without touching the database. Use it to decide whether to restart the process.',
  responses: {
    200: json(z.object({ status: z.literal('ok') }), 'The API is running'),
  },
});

const ReadySchema = z
  .object({
    status: z.enum(['ok', 'unavailable']),
    database: z.enum(['ok', 'unavailable']),
  })
  .openapi('Readiness');

const ready = createRoute({
  method: 'get',
  path: '/ready',
  tags: ['meta'],
  description:
    'Also checks that the database answers. Use it to decide whether to send traffic to this process.',
  responses: {
    200: json(ReadySchema, 'The API can serve requests'),
    503: json(ReadySchema, 'The database did not answer in time'),
  },
});

async function databaseAnswers(db: Database) {
  let timer: Timer | undefined;
  const timeout = new Promise<false>((resolve) => {
    timer = setTimeout(() => resolve(false), READY_TIMEOUT_MS);
  });
  const query = db.execute(sql`select 1`).then(
    () => true,
    () => false,
  );
  const answered = await Promise.race([query, timeout]);
  clearTimeout(timer);
  return answered;
}

export function healthRoutes(db: Database) {
  return createRouter()
    .openapi(health, (c) => c.json({ status: 'ok' as const }, 200))
    .openapi(ready, async (c) =>
      (await databaseAnswers(db))
        ? c.json({ status: 'ok' as const, database: 'ok' as const }, 200)
        : c.json(
            {
              status: 'unavailable' as const,
              database: 'unavailable' as const,
            },
            503,
          ),
    );
}
