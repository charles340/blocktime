import { localUser } from './auth/middleware';
import type { Database } from './db/client';
import { createRouter } from './http';
import { openApiInfo } from './openapi';
import { aircraftRoutes } from './routes/aircraft';
import { currencyRoutes } from './routes/currency';
import { exportRoutes } from './routes/export';
import { flightRoutes } from './routes/flights';
import { healthRoutes } from './routes/health';
import { totalsRoutes } from './routes/totals';
import { weatherRoutes } from './routes/weather';
import { createWeatherService, type WeatherService } from './weather/service';

export type AppDeps = {
  db: Database;
  /** Clock used for the rolling periods. Tests pin it to a fixed instant. */
  now?: () => Date;
  /** Defaults to the live aviationweather.gov client. */
  weather?: WeatherService;
};

export function createApp({
  db,
  now = () => new Date(),
  weather = createWeatherService(),
}: AppDeps) {
  const app = createRouter();

  // Open to anyone: the health check and the API description.
  app.route('/api', healthRoutes());
  app.doc31('/api/openapi.json', openApiInfo);

  // Everything registered below this line belongs to a user.
  app.use('/api/*', localUser(db));
  app.route('/api', aircraftRoutes(db));
  app.route('/api', flightRoutes(db));
  app.route('/api', totalsRoutes(db, now));
  app.route('/api', currencyRoutes(db, now));
  app.route('/api', exportRoutes(db, now));
  app.route('/api', weatherRoutes(weather));

  app.notFound((c) => c.json({ error: 'Not found' }, 404));
  app.onError((err, c) => {
    console.error(err);
    return c.json({ error: 'Internal server error' }, 500);
  });

  return app;
}
