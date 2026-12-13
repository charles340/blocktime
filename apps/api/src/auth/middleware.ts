import type { Context } from 'hono';
import { getCookie } from 'hono/cookie';
import { createMiddleware } from 'hono/factory';
import type { Database } from '../db/client';
import type { AppEnv } from '../http';
import type { AuthConfig } from './config';
import { findSessionUser } from './sessions';
import { findOrCreateLocalUser, type SessionUser } from './user';

export const SESSION_COOKIE = 'blocktime_session';

/** Cookies get the Secure flag when the site is served over https. */
export function sessionCookieIsSecure(auth: AuthConfig) {
  return auth.mode === 'oauth' && auth.origin.startsWith('https://');
}

export type AuthDeps = {
  auth: AuthConfig;
  db: Database;
  now: () => Date;
};

// The local user is looked up once per database and shared by all requests.
const localUsers = new WeakMap<Database, Promise<SessionUser>>();

function localUser(db: Database) {
  let user = localUsers.get(db);
  if (!user) {
    user = findOrCreateLocalUser(db);
    localUsers.set(db, user);
    // A failed lookup is not kept, so the next request tries again.
    user.catch(() => localUsers.delete(db));
  }
  return user;
}

/** Who is making this request, if anyone. */
export async function currentUser(
  { auth, db, now }: AuthDeps,
  c: Context,
): Promise<SessionUser | undefined> {
  if (auth.mode === 'local') return localUser(db);
  const token = getCookie(c, SESSION_COOKIE);
  return token ? findSessionUser(db, token, now()) : undefined;
}

/** Puts the user on the context, or answers 401 when nobody is signed in. */
export function requireUser(deps: AuthDeps) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const user = await currentUser(deps, c);
    if (!user) return c.json({ error: 'Sign in to continue' }, 401);
    c.set('user', user);
    await next();
  });
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Refuses a request that changes something when the browser says it was
 * made by another site. The session cookie is SameSite=Lax, which already
 * keeps it off such requests; this is a second check.
 */
export function sameOrigin(origin: string) {
  return createMiddleware(async (c, next) => {
    const from = c.req.header('origin');
    if (!SAFE_METHODS.has(c.req.method) && from && from !== origin) {
      return c.json({ error: 'Cross-site request refused' }, 403);
    }
    await next();
  });
}
