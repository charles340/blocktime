import { and, eq, gt, lte } from 'drizzle-orm';
import type { Database } from '../db/client';
import { sessions, users } from '../db/schema';
import { randomToken, sha256 } from './oauth';
import { userColumns, type SessionUser } from './user';

export const SESSION_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Starts a session and returns the token to put in the cookie. */
export async function createSession(db: Database, userId: number, now: Date) {
  const token = randomToken();
  const expiresAt = new Date(now.getTime() + SESSION_DAYS * DAY_MS);
  await db
    .insert(sessions)
    .values({ tokenHash: sha256(token), userId, expiresAt });
  return { token, expiresAt };
}

/** The user a cookie token belongs to, unless the session has run out. */
export async function findSessionUser(
  db: Database,
  token: string,
  now: Date,
): Promise<SessionUser | undefined> {
  const [user] = await db
    .select(userColumns)
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(
      and(eq(sessions.tokenHash, sha256(token)), gt(sessions.expiresAt, now)),
    )
    .limit(1);
  return user;
}

export async function deleteSession(db: Database, token: string) {
  await db.delete(sessions).where(eq(sessions.tokenHash, sha256(token)));
}

export async function deleteExpiredSessions(db: Database, now: Date) {
  await db.delete(sessions).where(lte(sessions.expiresAt, now));
}
