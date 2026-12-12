import { PROVIDER_IDS, type ProviderId } from './providers';

export type ProviderCredentials = { clientId: string; clientSecret: string };

export type AuthConfig =
  /** No sign-in. Every request is the built-in local user. */
  | { mode: 'local' }
  | {
      mode: 'oauth';
      /** Origin the browser uses for the app, such as https://example.com. */
      origin: string;
      providers: Partial<Record<ProviderId, ProviderCredentials>>;
    };

type AuthEnv = {
  AUTH_DISABLED: boolean;
  PUBLIC_URL?: string;
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
};

const ENV_PREFIX: Record<ProviderId, 'GITHUB' | 'GOOGLE'> = {
  github: 'GITHUB',
  google: 'GOOGLE',
};

/**
 * Decides how the server authenticates from its environment. It refuses to
 * guess: with no provider configured the server only starts when sign-in was
 * switched off on purpose, so a hosted copy cannot end up open by accident.
 */
export function authConfigFromEnv(env: AuthEnv): AuthConfig {
  const providers: Partial<Record<ProviderId, ProviderCredentials>> = {};
  for (const id of PROVIDER_IDS) {
    const prefix = ENV_PREFIX[id];
    const clientId = env[`${prefix}_CLIENT_ID`];
    const clientSecret = env[`${prefix}_CLIENT_SECRET`];
    if (clientId && clientSecret) {
      providers[id] = { clientId, clientSecret };
    } else if (clientId || clientSecret) {
      throw new Error(
        `Set both ${prefix}_CLIENT_ID and ${prefix}_CLIENT_SECRET, or neither`,
      );
    }
  }

  const configured = Object.keys(providers).length > 0;
  if (env.AUTH_DISABLED) {
    if (configured) {
      throw new Error(
        'AUTH_DISABLED is set together with a sign-in provider. Remove one of them.',
      );
    }
    return { mode: 'local' };
  }
  if (!configured) {
    throw new Error(
      'No sign-in provider is configured. Set GITHUB_CLIENT_ID and ' +
        'GITHUB_CLIENT_SECRET (or the GOOGLE_ pair), or set AUTH_DISABLED=true ' +
        'to run without sign-in on your own machine.',
    );
  }
  if (!env.PUBLIC_URL) {
    throw new Error(
      'Set PUBLIC_URL to the address people open the app at. The sign-in ' +
        'callback is built from it.',
    );
  }

  const url = new URL(env.PUBLIC_URL);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('PUBLIC_URL must start with https:// or http://');
  }
  return { mode: 'oauth', origin: url.origin, providers };
}
