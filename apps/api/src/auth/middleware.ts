import { createMiddleware } from 'hono/factory';
import type { Database } from '../db/client';
import type { AppEnv } from '../http';
import { findOrCreateLocalUser, type SessionUser } from './user';

/** Runs every request as the built-in local user. */
export function localUser(db: Database) {
  // Looked up once and shared by all requests.
  let user: Promise<SessionUser> | undefined;

  return createMiddleware<AppEnv>(async (c, next) => {
    user ??= findOrCreateLocalUser(db);
    c.set('user', await user);
    await next();
  });
}
