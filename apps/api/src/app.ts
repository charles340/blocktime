import type { Database } from './db/client';
import { createRouter } from './http';
import { aircraftRoutes } from './routes/aircraft';
import { flightRoutes } from './routes/flights';
import { healthRoutes } from './routes/health';

export type AppDeps = {
  db: Database;
};

export function createApp({ db }: AppDeps) {
  const app = createRouter();

  app.route('/api', healthRoutes());
  app.route('/api', aircraftRoutes(db));
  app.route('/api', flightRoutes(db));

  app.notFound((c) => c.json({ error: 'Not found' }, 404));
  app.onError((err, c) => {
    console.error(err);
    return c.json({ error: 'Internal server error' }, 500);
  });

  return app;
}
