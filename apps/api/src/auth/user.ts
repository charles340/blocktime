import { and, eq } from 'drizzle-orm';
import type { Database } from '../db/client';
import { users } from '../db/schema';

/** The signed-in pilot, as the routes see them. */
export type SessionUser = {
  id: number;
  name: string;
  avatarUrl: string | null;
};

export const userColumns = {
  id: users.id,
  name: users.name,
  avatarUrl: users.avatarUrl,
};

const LOCAL = {
  provider: 'local',
  providerAccountId: 'local',
  name: 'Local pilot',
};

/**
 * The one user of an installation that runs without sign-in. The row is
 * created the first time it is needed.
 */
export async function findOrCreateLocalUser(
  db: Database,
): Promise<SessionUser> {
  await db.insert(users).values(LOCAL).onConflictDoNothing();
  const [user] = await db
    .select(userColumns)
    .from(users)
    .where(
      and(
        eq(users.provider, LOCAL.provider),
        eq(users.providerAccountId, LOCAL.providerAccountId),
      ),
    )
    .limit(1);
  return user!;
}
