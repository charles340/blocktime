import type { Database } from './db/client';
import { createRouter } from './http';
import { aircraftRoutes } from './routes/aircraft';
import { currencyRoutes } from './routes/currency';
import { flightRoutes } from './routes/flights';
import { healthRoutes } from './routes/health';
import { totalsRoutes } from './routes/totals';

export type AppDeps = {
  db: Database;
  /** Clock used for the rolling periods. Tests pin it to a fixed instant. */
  now?: () => Date;
};

export function createApp({ db, now = () => new Date() }: AppDeps) {
  const app = createRouter();

  app.route('/api', healthRoutes());
  app.route('/api', aircraftRoutes(db));
  app.route('/api', flightRoutes(db));
  app.route('/api', totalsRoutes(db, now));
  app.route('/api', currencyRoutes(db, now));

  app.notFound((c) => c.json({ error: 'Not found' }, 404));
  app.onError((err, c) => {
    console.error(err);
    return c.json({ error: 'Internal server error' }, 500);
  });

  return app;
}
