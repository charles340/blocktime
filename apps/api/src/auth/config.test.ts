import { describe, expect, test } from 'bun:test';
import { authConfigFromEnv } from './config';

const github = {
  GITHUB_CLIENT_ID: 'id',
  GITHUB_CLIENT_SECRET: 'secret',
};

describe('authConfigFromEnv', () => {
  test('uses the providers that have both values', () => {
    expect(
      authConfigFromEnv({
        AUTH_DISABLED: false,
        PUBLIC_URL: 'https://logbook.example.com/',
        ...github,
      }),
    ).toEqual({
      mode: 'oauth',
      origin: 'https://logbook.example.com',
      providers: { github: { clientId: 'id', clientSecret: 'secret' } },
    });
  });

  test('runs without sign-in only when told to', () => {
    expect(authConfigFromEnv({ AUTH_DISABLED: true })).toEqual({
      mode: 'local',
    });
    expect(() => authConfigFromEnv({ AUTH_DISABLED: false })).toThrow(
      'No sign-in provider is configured',
    );
  });

  test('rejects half a provider', () => {
    expect(() =>
      authConfigFromEnv({ AUTH_DISABLED: false, GOOGLE_CLIENT_ID: 'id' }),
    ).toThrow('GOOGLE_CLIENT_SECRET');
  });

  test('needs the public address for the callback', () => {
    expect(() =>
      authConfigFromEnv({ AUTH_DISABLED: false, ...github }),
    ).toThrow('PUBLIC_URL');
  });

  test('rejects sign-in switched off and configured at once', () => {
    expect(() =>
      authConfigFromEnv({
        AUTH_DISABLED: true,
        PUBLIC_URL: 'https://logbook.example.com',
        ...github,
      }),
    ).toThrow('AUTH_DISABLED');
  });
});
