import { createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { USER_AGENT, type Fetcher } from '../outbound';
import { PROVIDERS, type Profile, type ProviderId } from './providers';

const PROVIDER_TIMEOUT_MS = 10_000;

/** The provider refused the sign-in or sent something unusable. */
export class OAuthError extends Error {
  override name = 'OAuthError';
}

/** A random value that is safe to put in a URL or a cookie. */
export function randomToken() {
  return randomBytes(32).toString('base64url');
}

export function sha256(value: string) {
  return createHash('sha256').update(value).digest('base64url');
}

type AuthorizationRequest = {
  clientId: string;
  redirectUri: string;
  /** Echoed back by the provider and compared on return. */
  state: string;
  /** The PKCE secret; only its hash goes to the provider at this step. */
  codeVerifier: string;
};

/** Where to send the browser so the person can approve the sign-in. */
export function authorizationUrl(
  provider: ProviderId,
  request: AuthorizationRequest,
) {
  const { authorizeUrl, scope } = PROVIDERS[provider];
  const url = new URL(authorizeUrl);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', request.clientId);
  url.searchParams.set('redirect_uri', request.redirectUri);
  url.searchParams.set('state', request.state);
  url.searchParams.set('code_challenge', sha256(request.codeVerifier));
  url.searchParams.set('code_challenge_method', 'S256');
  if (scope) url.searchParams.set('scope', scope);
  return url.toString();
}

const TokenResponse = z.object({ access_token: z.string().min(1) });

type CodeExchange = {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  code: string;
  codeVerifier: string;
};

async function readJson(response: Response) {
  try {
    return (await response.json()) as unknown;
  } catch {
    return undefined;
  }
}

/**
 * Trades the code from the callback for an access token, then reads the
 * account's profile with it. The token is used once and not kept.
 */
export async function fetchProfile(
  provider: ProviderId,
  exchange: CodeExchange,
  fetcher: Fetcher,
): Promise<Profile> {
  const { tokenUrl, profileUrl, toProfile } = PROVIDERS[provider];

  const tokenResponse = await fetcher(tokenUrl, {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/x-www-form-urlencoded',
      'user-agent': USER_AGENT,
    },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code: exchange.code,
      redirect_uri: exchange.redirectUri,
      client_id: exchange.clientId,
      client_secret: exchange.clientSecret,
      code_verifier: exchange.codeVerifier,
    }).toString(),
    signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
  });
  // GitHub answers 200 with an error field when it rejects a code, so the
  // body decides, not the status alone.
  const token = TokenResponse.safeParse(await readJson(tokenResponse));
  if (!tokenResponse.ok || !token.success) {
    throw new OAuthError(`${provider} did not accept the sign-in code`);
  }

  const profileResponse = await fetcher(profileUrl, {
    headers: {
      accept: 'application/json',
      authorization: `Bearer ${token.data.access_token}`,
      'user-agent': USER_AGENT,
    },
    signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
  });
  if (!profileResponse.ok) {
    throw new OAuthError(`${provider} did not return the account profile`);
  }
  try {
    return toProfile(await readJson(profileResponse));
  } catch (cause) {
    throw new OAuthError(`${provider} sent an unexpected profile`, { cause });
  }
}
