import type { Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { secureHeaders } from 'hono/secure-headers';
import { createAirportService, type AirportService } from './airports';
import type { AuthConfig } from './auth/config';
import { requireUser, sameOrigin } from './auth/middleware';
import type { Database } from './db/client';
import { createRouter } from './http';
import { requestLog } from './logging';
import { openApiInfo } from './openapi';
import type { Fetcher } from './outbound';
import { rateLimit } from './rate-limit';
import { accountRoutes } from './routes/account';
import { aircraftRoutes } from './routes/aircraft';
import { authRoutes } from './routes/auth';
import { currencyRoutes } from './routes/currency';
import { exportRoutes } from './routes/export';
import { flightRoutes } from './routes/flights';
import { healthRoutes } from './routes/health';
import { importRoutes, MAX_IMPORT_BYTES } from './routes/import';
import { nightRoutes } from './routes/night';
import { sunRoutes } from './routes/sun';
import { totalsRoutes } from './routes/totals';
import { weatherRoutes } from './routes/weather';
import { createWeatherService, type WeatherService } from './weather/service';
import { serveWebApp } from './web';

export const MAX_BODY_BYTES = 64 * 1024;
// Weather and night time can go out to aviationweather.gov, a shared public
// service, so each pilot gets this many of them a minute. The pages ask for
// far fewer.
export const OUTBOUND_PER_MINUTE = 60;

export type AppDeps = {
  db: Database;
  /** Clock used for the rolling periods. Tests pin it to a fixed instant. */
  now?: () => Date;
  /** Defaults to the live aviationweather.gov client. */
  weather?: WeatherService;
  /** Airport positions, also from aviationweather.gov by default. */
  airports?: AirportService;
  /** Defaults to no sign-in, with every request as the local user. */
  auth?: AuthConfig;
  /** Used to reach the sign-in providers. Tests pass a stand-in. */
  fetcher?: Fetcher;
  /** Directory with the built web app. Without it only the API is served. */
  webDist?: string;
  /** Gets one line per request. Without it nothing is logged. */
  log?: (line: string) => void;
};

export function createApp({
  db,
  now = () => new Date(),
  weather = createWeatherService(),
  airports = createAirportService(),
  auth = { mode: 'local' },
  fetcher = fetch,
  webDist,
  log,
}: AppDeps) {
  const app = createRouter();

  if (log) app.use('*', requestLog(log));

  app.use(
    '*',
    secureHeaders({
      contentSecurityPolicy: {
        defaultSrc: ["'self'"],
        // Account pictures come from the sign-in provider.
        imgSrc: ["'self'", 'https:', 'data:'],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
      },
      // Not the no-referrer default: under it a browser sends Origin: null
      // with a plain form POST, and sameOrigin() refuses that.
      referrerPolicy: 'same-origin',
    }),
  );

  // Open to anyone: the health check and the API description.
  app.route('/api', healthRoutes(db));
  app.doc31('/api/openapi.json', openApiInfo);

  // A flight with the longest remarks allowed is under two kilobytes. Only
  // a logbook file for import is bigger.
  const tooLarge = (c: Context) =>
    c.json({ error: 'Request body too large' }, 413);
  const smallBody = bodyLimit({ maxSize: MAX_BODY_BYTES, onError: tooLarge });
  const importBody = bodyLimit({
    maxSize: MAX_IMPORT_BYTES,
    onError: tooLarge,
  });
  app.use('/api/*', (c, next) =>
    c.req.path.startsWith('/api/import/')
      ? importBody(c, next)
      : smallBody(c, next),
  );
  if (auth.mode === 'oauth') app.use('/api/*', sameOrigin(auth.origin));
  app.route('/api', authRoutes({ auth, db, now, fetcher }));

  // Everything registered below this line needs a signed-in user.
  app.use('/api/*', requireUser({ auth, db, now }));
  app.route('/api', aircraftRoutes(db));
  app.route('/api', flightRoutes(db));
  app.route('/api', totalsRoutes(db, now));
  app.route('/api', currencyRoutes(db, now));
  app.route('/api', exportRoutes(db, now));
  app.route('/api', importRoutes(db));
  app.route('/api', accountRoutes({ auth, db }));

  const outbound = rateLimit({
    limit: OUTBOUND_PER_MINUTE,
    windowMs: 60_000,
    key: (c) => String(c.var.user.id),
  });
  app.use('/api/weather/*', outbound);
  app.use('/api/night', outbound);
  app.use('/api/sun', outbound);
  app.route('/api', weatherRoutes(weather));
  app.route('/api', nightRoutes(airports));
  app.route('/api', sunRoutes(airports, now));

  app.all('/api/*', (c) => c.json({ error: 'Not found' }, 404));
  if (webDist) app.on(['GET', 'HEAD'], '*', serveWebApp(webDist));

  app.notFound((c) => c.json({ error: 'Not found' }, 404));
  app.onError((err, c) => {
    console.error(err);
    return c.json({ error: 'Internal server error' }, 500);
  });

  return app;
}
