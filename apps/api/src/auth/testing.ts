import type { Fetcher } from '../outbound';
import type { AuthConfig } from './config';
import { sha256 } from './oauth';
import { PROVIDERS, type ProviderId } from './providers';

export const TEST_ORIGIN = 'https://logbook.test';

export const testAuth: AuthConfig = {
  mode: 'oauth',
  origin: TEST_ORIGIN,
  providers: {
    github: { clientId: 'github-id', clientSecret: 'github-secret' },
    google: { clientId: 'google-id', clientSecret: 'google-secret' },
  },
};

/**
 * Stands in for the sign-in providers. Each code it is given maps to the
 * profile JSON that provider would return, and the token endpoint checks the
 * client secret and the PKCE verifier the way a real one does.
 */
export function fakeProviders(accounts: Record<string, unknown>) {
  /** The code_challenge of the sign-in in progress, set by the test. */
  let challenge: string | undefined;
  const requests: { url: string; body: URLSearchParams }[] = [];

  const fetcher: Fetcher = async (url, init) => {
    const body = new URLSearchParams(String(init?.body ?? ''));
    requests.push({ url, body });

    for (const id of Object.keys(PROVIDERS) as ProviderId[]) {
      const provider = PROVIDERS[id];
      if (url === provider.tokenUrl) {
        const code = body.get('code') ?? '';
        const valid =
          code in accounts &&
          body.get('client_secret') === `${id}-secret` &&
          sha256(body.get('code_verifier') ?? '') === challenge;
        // GitHub reports a rejected code with status 200.
        return valid
          ? Response.json({ access_token: `token:${code}` })
          : Response.json({ error: 'bad_verification_code' });
      }
      if (url === provider.profileUrl) {
        const headers = new Headers(init?.headers);
        const code = headers.get('authorization')?.replace('Bearer token:', '');
        return code && code in accounts
          ? Response.json(accounts[code])
          : new Response('unauthorized', { status: 401 });
      }
    }
    return new Response('not found', { status: 404 });
  };

  return {
    fetcher,
    requests,
    expectChallenge(value: string) {
      challenge = value;
    },
  };
}
