import { createRouter } from './http';
import { healthRoutes } from './routes/health';

export function createApp() {
  const app = createRouter();

  app.route('/api', healthRoutes());

  app.notFound((c) => c.json({ error: 'Not found' }, 404));
  app.onError((err, c) => {
    console.error(err);
    return c.json({ error: 'Internal server error' }, 500);
  });

  return app;
}
