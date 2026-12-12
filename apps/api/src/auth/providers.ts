import { z } from 'zod';

export const PROVIDER_IDS = ['github', 'google'] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];

/** What is kept of an account at a provider. No email address is asked for. */
export type Profile = {
  accountId: string;
  name: string;
  avatarUrl: string | null;
};

type Provider = {
  authorizeUrl: string;
  tokenUrl: string;
  profileUrl: string;
  /** Empty when the default grant already covers the public profile. */
  scope: string;
  toProfile: (json: unknown) => Profile;
};

const GithubUser = z.object({
  id: z.number(),
  login: z.string(),
  name: z.string().nullish(),
  avatar_url: z.string().nullish(),
});

const GoogleUser = z.object({
  sub: z.string(),
  name: z.string().optional(),
  picture: z.string().optional(),
});

export const PROVIDERS: Record<ProviderId, Provider> = {
  github: {
    authorizeUrl: 'https://github.com/login/oauth/authorize',
    tokenUrl: 'https://github.com/login/oauth/access_token',
    profileUrl: 'https://api.github.com/user',
    scope: '',
    toProfile(json) {
      const user = GithubUser.parse(json);
      return {
        accountId: String(user.id),
        // The display name is optional on GitHub; the login always exists.
        name: user.name || user.login,
        avatarUrl: user.avatar_url ?? null,
      };
    },
  },
  google: {
    authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    profileUrl: 'https://openidconnect.googleapis.com/v1/userinfo',
    scope: 'openid profile',
    toProfile(json) {
      const user = GoogleUser.parse(json);
      return {
        accountId: user.sub,
        name: user.name ?? 'Pilot',
        avatarUrl: user.picture ?? null,
      };
    },
  },
};

export function isProviderId(value: string): value is ProviderId {
  return (PROVIDER_IDS as readonly string[]).includes(value);
}
