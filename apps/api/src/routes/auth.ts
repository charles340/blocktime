import { createRoute, z } from '@hono/zod-openapi';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import {
  currentUser,
  SESSION_COOKIE,
  sessionCookieIsSecure,
  type AuthDeps,
} from '../auth/middleware';
import {
  authorizationUrl,
  fetchProfile,
  OAuthError,
  randomToken,
} from '../auth/oauth';
import { isProviderId, PROVIDER_IDS, type ProviderId } from '../auth/providers';
import {
  createSession,
  deleteExpiredSessions,
  deleteSession,
  SESSION_DAYS,
} from '../auth/sessions';
import { userColumns } from '../auth/user';
import { users } from '../db/schema';
import { createRouter, json, orNull } from '../http';
import type { Fetcher } from '../outbound';

const UserSchema = z
  .object({
    id: z.number().int(),
    name: z.string(),
    avatarUrl: z.string().nullable(),
  })
  .openapi('User');

const SessionSchema = z
  .object({
    user: orNull(UserSchema),
    providers: z.array(z.enum(PROVIDER_IDS)).openapi({
      description:
        'Sign-in options to offer. Empty when the server runs without sign-in.',
    }),
  })
  .openapi('Session');

const session = createRoute({
  method: 'get',
  path: '/session',
  tags: ['auth'],
  responses: {
    200: json(SessionSchema, 'Who is signed in, if anyone'),
  },
});

const logout = createRoute({
  method: 'post',
  path: '/auth/logout',
  tags: ['auth'],
  responses: {
    204: { description: 'Signed out' },
  },
});

// Holds the state and the PKCE secret between leaving for the provider and
// coming back. Only sent to the sign-in routes.
const FLOW_COOKIE = 'blocktime_oauth';
const FLOW_PATH = '/api/auth';
const FLOW_SECONDS = 10 * 60;
const DAY_SECONDS = 24 * 60 * 60;

type AuthRouteDeps = AuthDeps & { fetcher: Fetcher };

export function authRoutes(deps: AuthRouteDeps) {
  const { auth, db, now, fetcher } = deps;
  const secure = sessionCookieIsSecure(auth);
  const providers =
    auth.mode === 'oauth' ? (Object.keys(auth.providers) as ProviderId[]) : [];

  const router = createRouter()
    .openapi(session, async (c) => {
      const user = await currentUser(deps, c);
      return c.json({ user: user ?? null, providers }, 200);
    })
    .openapi(logout, async (c) => {
      const token = getCookie(c, SESSION_COOKIE);
      if (token) await deleteSession(db, token);
      deleteCookie(c, SESSION_COOKIE, { path: '/', secure });
      return c.body(null, 204);
    });

  // The two redirects of the sign-in are not part of the JSON API, so they
  // are left out of the OpenAPI document.
  router.get('/auth/:provider/login', (c) => {
    const provider = c.req.param('provider');
    const credentials =
      auth.mode === 'oauth' && isProviderId(provider)
        ? auth.providers[provider]
        : undefined;
    if (auth.mode !== 'oauth' || !isProviderId(provider) || !credentials) {
      return c.json({ error: 'This sign-in option is not available' }, 404);
    }

    const state = randomToken();
    const codeVerifier = randomToken();
    setCookie(c, FLOW_COOKIE, `${provider}.${state}.${codeVerifier}`, {
      path: FLOW_PATH,
      httpOnly: true,
      secure,
      // Lax, because the provider sends the browser back with a link.
      sameSite: 'Lax',
      maxAge: FLOW_SECONDS,
    });
    return c.redirect(
      authorizationUrl(provider, {
        clientId: credentials.clientId,
        redirectUri: `${auth.origin}/api/auth/${provider}/callback`,
        state,
        codeVerifier,
      }),
      302,
    );
  });

  router.get('/auth/:provider/callback', async (c) => {
    if (auth.mode !== 'oauth') {
      return c.json({ error: 'This sign-in option is not available' }, 404);
    }
    const failed = () => c.redirect(`${auth.origin}/?signin=failed`, 302);

    const provider = c.req.param('provider');
    const flow = getCookie(c, FLOW_COOKIE);
    deleteCookie(c, FLOW_COOKIE, { path: FLOW_PATH, secure });

    const credentials = isProviderId(provider)
      ? auth.providers[provider]
      : undefined;
    const [flowProvider, state, codeVerifier] = (flow ?? '').split('.');
    const code = c.req.query('code');
    if (
      !isProviderId(provider) ||
      !credentials ||
      flowProvider !== provider ||
      !state ||
      !codeVerifier ||
      !code ||
      c.req.query('state') !== state
    ) {
      return failed();
    }

    let profile;
    try {
      profile = await fetchProfile(
        provider,
        {
          ...credentials,
          redirectUri: `${auth.origin}/api/auth/${provider}/callback`,
          code,
          codeVerifier,
        },
        fetcher,
      );
    } catch (err) {
      // A refused code is routine. Anything else gets its stack trace.
      console.error(
        `sign-in with ${provider} failed:`,
        err instanceof OAuthError ? err.message : err,
      );
      return failed();
    }

    const [user] = await db
      .insert(users)
      .values({
        provider,
        providerAccountId: profile.accountId,
        name: profile.name,
        avatarUrl: profile.avatarUrl,
      })
      .onConflictDoUpdate({
        target: [users.provider, users.providerAccountId],
        set: { name: profile.name, avatarUrl: profile.avatarUrl },
      })
      .returning(userColumns);

    await deleteExpiredSessions(db, now());
    const { token } = await createSession(db, user!.id, now());
    setCookie(c, SESSION_COOKIE, token, {
      path: '/',
      httpOnly: true,
      secure,
      sameSite: 'Lax',
      maxAge: SESSION_DAYS * DAY_SECONDS,
    });
    return c.redirect(`${auth.origin}/`, 302);
  });

  return router;
}
