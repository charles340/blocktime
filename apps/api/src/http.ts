import { OpenAPIHono, z } from '@hono/zod-openapi';
import type { SessionUser } from './auth/user';

/** What the middleware puts on the request context for the routes. */
export type AppEnv = { Variables: { user: SessionUser } };

export const ErrorSchema = z
  .object({
    error: z.string(),
    issues: z
      .array(z.object({ path: z.string(), message: z.string() }))
      .optional(),
  })
  .openapi('Error');

export const IdParam = z.object({
  id: z.coerce
    .number()
    .int()
    .positive()
    .openapi({ param: { name: 'id', in: 'path' }, example: 1 }),
});

/**
 * A named schema or null. Calling `.nullable()` on a schema registered with
 * `.openapi('Name')` makes the shared component itself nullable in the
 * generated document and drops the null where it is used. A union keeps the
 * null at the point of use.
 */
export function orNull<T extends z.ZodType>(schema: T) {
  return z.union([schema, z.null()]);
}

/** Response entry for a route definition with a JSON body. */
export function json<T extends z.ZodType>(schema: T, description: string) {
  return { content: { 'application/json': { schema } }, description };
}

// Sub-routers do not inherit the parent's validation hook, so every router is
// built here to get the same 400 body for a failed schema check.
export function createRouter() {
  return new OpenAPIHono<AppEnv>({
    defaultHook: (result, c) => {
      if (result.success) return;
      return c.json(
        {
          error: 'Invalid request',
          issues: result.error.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message,
          })),
        },
        400,
      );
    },
  });
}
