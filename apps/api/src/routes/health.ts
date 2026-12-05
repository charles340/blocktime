import { createRoute, z } from '@hono/zod-openapi';
import { createRouter, json } from '../http';

const health = createRoute({
  method: 'get',
  path: '/health',
  tags: ['meta'],
  responses: {
    200: json(z.object({ status: z.literal('ok') }), 'The API is running'),
  },
});

export function healthRoutes() {
  return createRouter().openapi(health, (c) =>
    c.json({ status: 'ok' as const }, 200),
  );
}
