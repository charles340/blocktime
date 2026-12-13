import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { fakeProviders, TEST_ORIGIN, testAuth } from '../auth/testing';
import { createTestApp, type TestApp } from '../testing';

let t: TestApp;
let clock = new Date('2026-06-01T12:00:00Z');

const providers = fakeProviders({
  'code-ana': { id: 101, login: 'ana', name: 'Ana Horvat', avatar_url: null },
  'code-ben': { id: 202, login: 'ben', name: null },
  'code-google': { sub: 'g-303', name: 'Cora Lee', picture: 'https://x/p.png' },
});

type SessionBody = {
  user: { id: number; name: string; avatarUrl: string | null } | null;
  providers: string[];
};

beforeAll(async () => {
  t = await createTestApp({
    auth: testAuth,
    fetcher: providers.fetcher,
    now: () => clock,
  });
});

afterAll(() => t.close());

/** name=value pairs from the Set-Cookie headers, ready to send back. */
function cookiesFrom(res: Response) {
  return res.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0]!)
    .filter((pair) => !pair.endsWith('='))
    .join('; ');
}

function request(
  method: string,
  path: string,
  options: { cookie?: string; body?: unknown; origin?: string } = {},
) {
  const headers: Record<string, string> = {};
  if (options.cookie) headers.cookie = options.cookie;
  if (options.origin) headers.origin = options.origin;
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  return t.app.request(path, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
}

/** Walks the redirect to the provider and back. Returns the session cookie. */
async function signIn(provider: string, code: string) {
  const login = await request('GET', `/api/auth/${provider}/login`);
  const authorize = new URL(login.headers.get('location')!);
  providers.expectChallenge(authorize.searchParams.get('code_challenge')!);
  const state = authorize.searchParams.get('state')!;

  const callback = await request(
    'GET',
    `/api/auth/${provider}/callback?code=${code}&state=${state}`,
    { cookie: cookiesFrom(login) },
  );
  return { login, authorize, callback, cookie: cookiesFrom(callback) };
}

const cessna = { registration: '9A-DAB', type: 'C172', class: 'sep' };

describe('signed out', () => {
  test('the session lists the sign-in options and no user', async () => {
    const res = await request('GET', '/api/session');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      user: null,
      providers: ['github', 'google'],
    });
  });

  test('the logbook answers 401', async () => {
    for (const path of ['/api/aircraft', '/api/flights', '/api/totals']) {
      const res = await request('GET', path);
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: 'Sign in to continue' });
    }
    expect((await request('GET', '/api/weather/KBOS')).status).toBe(401);
    expect((await request('GET', '/api/export/flights.csv')).status).toBe(401);
  });

  test('the health check and the API description stay open', async () => {
    expect((await request('GET', '/api/health')).status).toBe(200);
    expect((await request('GET', '/api/openapi.json')).status).toBe(200);
  });

  test('a made-up cookie is not a session', async () => {
    const res = await request('GET', '/api/aircraft', {
      cookie: 'blocktime_session=not-a-real-token',
    });
    expect(res.status).toBe(401);
  });
});

describe('sign-in', () => {
  test('sends the browser to the provider with state and PKCE', async () => {
    const login = await request('GET', '/api/auth/github/login');
    expect(login.status).toBe(302);

    const url = new URL(login.headers.get('location')!);
    expect(url.origin + url.pathname).toBe(
      'https://github.com/login/oauth/authorize',
    );
    expect(url.searchParams.get('client_id')).toBe('github-id');
    expect(url.searchParams.get('redirect_uri')).toBe(
      `${TEST_ORIGIN}/api/auth/github/callback`,
    );
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('state')).toHaveLength(43);
    expect(url.searchParams.get('code_challenge')).toHaveLength(43);

    const [cookie] = login.headers.getSetCookie();
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('Secure');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain('Path=/api/auth');
  });

  test('signs in on return and remembers the account', async () => {
    const { callback, cookie } = await signIn('github', 'code-ana');
    expect(callback.status).toBe(302);
    expect(callback.headers.get('location')).toBe(`${TEST_ORIGIN}/`);

    const sessionCookie = callback.headers
      .getSetCookie()
      .find((value) => value.startsWith('blocktime_session='));
    expect(sessionCookie).toContain('HttpOnly');
    expect(sessionCookie).toContain('Secure');
    expect(sessionCookie).toContain('SameSite=Lax');
    expect(sessionCookie).toContain('Max-Age=2592000');

    const res = await request('GET', '/api/session', { cookie });
    const body = (await res.json()) as SessionBody;
    expect(body.user).toEqual({ id: 1, name: 'Ana Horvat', avatarUrl: null });

    // The same GitHub account signing in again is the same user.
    const again = await signIn('github', 'code-ana');
    const second = await request('GET', '/api/session', {
      cookie: again.cookie,
    });
    expect(((await second.json()) as SessionBody).user?.id).toBe(1);
  });

  test('falls back to the login when GitHub has no display name', async () => {
    const { cookie } = await signIn('github', 'code-ben');
    const res = await request('GET', '/api/session', { cookie });
    expect(((await res.json()) as SessionBody).user?.name).toBe('ben');
  });

  test('works with Google', async () => {
    const { authorize, cookie } = await signIn('google', 'code-google');
    expect(authorize.hostname).toBe('accounts.google.com');
    expect(authorize.searchParams.get('scope')).toBe('openid profile');

    const res = await request('GET', '/api/session', { cookie });
    expect(((await res.json()) as SessionBody).user).toMatchObject({
      name: 'Cora Lee',
      avatarUrl: 'https://x/p.png',
    });
  });

  test('refuses a callback whose state does not match', async () => {
    const login = await request('GET', '/api/auth/github/login');
    const callback = await request(
      'GET',
      '/api/auth/github/callback?code=code-ana&state=forged',
      { cookie: cookiesFrom(login) },
    );
    expect(callback.headers.get('location')).toBe(
      `${TEST_ORIGIN}/?signin=failed`,
    );
    expect(cookiesFrom(callback)).not.toContain('blocktime_session');
  });

  test('refuses a callback that did not start in this browser', async () => {
    const callback = await request(
      'GET',
      '/api/auth/github/callback?code=code-ana&state=anything',
    );
    expect(callback.headers.get('location')).toBe(
      `${TEST_ORIGIN}/?signin=failed`,
    );
  });

  test('refuses a code the provider rejects', async () => {
    const { callback, cookie } = await signIn('github', 'code-unknown');
    expect(callback.headers.get('location')).toBe(
      `${TEST_ORIGIN}/?signin=failed`,
    );
    expect(cookie).not.toContain('blocktime_session');
  });

  test('answers 404 for a provider that is not set up', async () => {
    expect((await request('GET', '/api/auth/gitlab/login')).status).toBe(404);
  });
});

describe('sessions', () => {
  test('signing out ends the session on the server', async () => {
    const { cookie } = await signIn('github', 'code-ana');
    expect((await request('GET', '/api/aircraft', { cookie })).status).toBe(
      200,
    );

    const out = await request('POST', '/api/auth/logout', {
      cookie,
      origin: TEST_ORIGIN,
    });
    expect(out.status).toBe(204);
    // The old cookie no longer works, even if a copy of it was kept.
    expect((await request('GET', '/api/aircraft', { cookie })).status).toBe(
      401,
    );
  });

  test('a session runs out after 30 days', async () => {
    const { cookie } = await signIn('github', 'code-ana');
    const start = clock;
    try {
      clock = new Date('2026-06-30T12:00:00Z');
      expect((await request('GET', '/api/aircraft', { cookie })).status).toBe(
        200,
      );
      clock = new Date('2026-07-01T12:00:01Z');
      expect((await request('GET', '/api/aircraft', { cookie })).status).toBe(
        401,
      );
    } finally {
      clock = start;
    }
  });

  test('a change sent from another site is refused', async () => {
    const { cookie } = await signIn('github', 'code-ana');
    const foreign = await request('POST', '/api/aircraft', {
      cookie,
      origin: 'https://elsewhere.example',
      body: cessna,
    });
    expect(foreign.status).toBe(403);

    const own = await request('POST', '/api/aircraft', {
      cookie,
      origin: TEST_ORIGIN,
      body: { ...cessna, registration: '9A-OWN' },
    });
    expect(own.status).toBe(201);
  });
});

describe('each pilot has their own logbook', () => {
  let ana: string;
  let ben: string;
  let anaAircraft: number;
  let anaFlight: number;

  const flightOn = (aircraftId: number) => ({
    aircraftId,
    departure: 'LDZA',
    arrival: 'LDSP',
    offBlock: '2026-05-01T08:00:00Z',
    onBlock: '2026-05-01T09:10:00Z',
    pilotFunction: 'pic',
    picName: 'Self',
    landingsDay: 1,
  });

  beforeAll(async () => {
    ana = (await signIn('github', 'code-ana')).cookie;
    ben = (await signIn('github', 'code-ben')).cookie;

    const aircraft = await request('POST', '/api/aircraft', {
      cookie: ana,
      body: cessna,
    });
    anaAircraft = ((await aircraft.json()) as { id: number }).id;
    const flight = await request('POST', '/api/flights', {
      cookie: ana,
      body: flightOn(anaAircraft),
    });
    anaFlight = ((await flight.json()) as { id: number }).id;
  });

  test('lists show only your own rows', async () => {
    for (const path of ['/api/aircraft', '/api/flights']) {
      const mine = await request('GET', path, { cookie: ana });
      expect(((await mine.json()) as unknown[]).length).toBeGreaterThan(0);
      const theirs = await request('GET', path, { cookie: ben });
      expect(await theirs.json()).toEqual([]);
    }
  });

  test('summaries and the export leave out other pilots', async () => {
    const totals = await request('GET', '/api/totals', { cookie: ben });
    expect(await totals.json()).toMatchObject({
      allTime: { flights: 0, totalMinutes: 0 },
      byType: [],
    });
    const currency = await request('GET', '/api/currency', { cookie: ben });
    expect(await currency.json()).toMatchObject({ groups: [] });
    const csv = await request('GET', '/api/export/flights.csv', {
      cookie: ben,
    });
    expect((await csv.text()).trim().split('\r\n')).toHaveLength(1);
  });

  test('another pilot cannot read, change or delete your flight', async () => {
    const path = `/api/flights/${anaFlight}`;
    expect((await request('GET', path, { cookie: ben })).status).toBe(404);
    expect(
      (
        await request('PUT', path, {
          cookie: ben,
          body: flightOn(anaAircraft),
        })
      ).status,
    ).toBe(400);
    expect((await request('DELETE', path, { cookie: ben })).status).toBe(404);
    expect((await request('GET', path, { cookie: ana })).status).toBe(200);
  });

  test('another pilot cannot change, delete or fly your aircraft', async () => {
    const path = `/api/aircraft/${anaAircraft}`;
    expect(
      (await request('PUT', path, { cookie: ben, body: cessna })).status,
    ).toBe(404);
    expect((await request('DELETE', path, { cookie: ben })).status).toBe(404);

    const res = await request('POST', '/api/flights', {
      cookie: ben,
      body: flightOn(anaAircraft),
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({
      issues: [{ path: 'aircraftId', message: 'Unknown aircraft' }],
    });
  });

  test('two pilots can each list the same registration', async () => {
    const res = await request('POST', '/api/aircraft', {
      cookie: ben,
      body: cessna,
    });
    expect(res.status).toBe(201);
    const again = await request('POST', '/api/aircraft', {
      cookie: ben,
      body: cessna,
    });
    expect(again.status).toBe(409);
  });
});

describe('without sign-in', () => {
  let local: TestApp;

  beforeAll(async () => {
    local = await createTestApp();
  });

  afterAll(() => local.close());

  test('every request is the local user', async () => {
    const res = await local.send('GET', '/api/session');
    expect(await res.json()).toEqual({
      user: { id: 1, name: 'Local pilot', avatarUrl: null },
      providers: [],
    });
    expect((await local.send('GET', '/api/aircraft')).status).toBe(200);
  });

  test('the sign-in routes are not there', async () => {
    const res = await local.send('GET', '/api/auth/github/login');
    expect(res.status).toBe(404);
  });
});

describe('deleting an account', () => {
  const flightOn = (aircraftId: number) => ({
    aircraftId,
    departure: 'LDZA',
    arrival: 'LDZD',
    offBlock: '2026-05-02T08:00:00Z',
    onBlock: '2026-05-02T09:00:00Z',
    pilotFunction: 'pic',
    picName: 'Self',
    landingsDay: 1,
  });

  async function addLogbook(cookie: string) {
    const created = await request('POST', '/api/aircraft', {
      cookie,
      body: { registration: '9A-DEL', type: 'PA28', class: 'sep' },
    });
    const { id } = (await created.json()) as { id: number };
    await request('POST', '/api/flights', { cookie, body: flightOn(id) });
  }

  test('removes the pilot, their logbook and their sessions', async () => {
    const cora = (await signIn('google', 'code-google')).cookie;
    const ben = (await signIn('github', 'code-ben')).cookie;
    await addLogbook(cora);
    await addLogbook(ben);
    const benFlightsBefore = await (
      await request('GET', '/api/flights', { cookie: ben })
    ).json();

    const before = await request('GET', '/api/flights', { cookie: cora });
    expect(await before.json()).toHaveLength(1);

    const res = await request('DELETE', '/api/account', { cookie: cora });
    expect(res.status).toBe(204);
    expect(res.headers.getSetCookie().join()).toContain('blocktime_session=;');

    const after = await request('GET', '/api/flights', { cookie: cora });
    expect(after.status).toBe(401);

    // Signing in again starts a new, empty account.
    const again = (await signIn('google', 'code-google')).cookie;
    const flights = await request('GET', '/api/flights', { cookie: again });
    expect(await flights.json()).toEqual([]);

    // Nobody else loses anything.
    const benFlights = await request('GET', '/api/flights', { cookie: ben });
    expect(await benFlights.json()).toEqual(benFlightsBefore);
  });

  test('needs a session', async () => {
    const res = await request('DELETE', '/api/account');
    expect(res.status).toBe(401);
  });

  test('is refused from another site', async () => {
    const ben = (await signIn('github', 'code-ben')).cookie;
    const res = await request('DELETE', '/api/account', {
      cookie: ben,
      origin: 'https://elsewhere.test',
    });
    expect(res.status).toBe(403);
    const still = await request('GET', '/api/aircraft', { cookie: ben });
    expect(still.status).toBe(200);
  });

  test('without sign-in, empties the local logbook and keeps working', async () => {
    const local = await createTestApp();
    try {
      const created = await local.send('POST', '/api/aircraft', cessna);
      const { id } = (await created.json()) as { id: number };
      await local.send('POST', '/api/flights', flightOn(id));

      const res = await local.send('DELETE', '/api/account');
      expect(res.status).toBe(204);

      expect(await (await local.send('GET', '/api/aircraft')).json()).toEqual(
        [],
      );
      const again = await local.send('POST', '/api/aircraft', cessna);
      expect(again.status).toBe(201);
    } finally {
      await local.close();
    }
  });
});
