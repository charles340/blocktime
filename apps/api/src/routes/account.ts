import { createRoute } from '@hono/zod-openapi';
import { eq } from 'drizzle-orm';
import { deleteCookie } from 'hono/cookie';
import type { AuthConfig } from '../auth/config';
import { SESSION_COOKIE, sessionCookieIsSecure } from '../auth/middleware';
import type { Database } from '../db/client';
import { aircraft, flights, users } from '../db/schema';
import { createRouter } from '../http';

const remove = createRoute({
  method: 'delete',
  path: '/account',
  tags: ['auth'],
  description:
    'Deletes every flight and aircraft of the signed-in pilot, then the account and its sessions. Without sign-in, the local logbook is emptied instead. There is no undo.',
  responses: {
    204: { description: 'The data is gone' },
  },
});

export function accountRoutes({
  auth,
  db,
}: {
  auth: AuthConfig;
  db: Database;
}) {
  return createRouter().openapi(remove, async (c) => {
    const ownerId = c.var.user.id;
    await db.transaction(async (tx) => {
      // Flights first, as an aircraft cannot go while a flight points at it.
      await tx.delete(flights).where(eq(flights.ownerId, ownerId));
      await tx.delete(aircraft).where(eq(aircraft.ownerId, ownerId));
      // The built-in local user stays, so that logbook just starts empty.
      // A real account goes, and its sessions with it.
      if (auth.mode === 'oauth') {
        await tx.delete(users).where(eq(users.id, ownerId));
      }
    });
    deleteCookie(c, SESSION_COOKIE, {
      path: '/',
      secure: sessionCookieIsSecure(auth),
    });
    return c.body(null, 204);
  });
}
