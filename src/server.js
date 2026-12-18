import express from 'express';
import { pathToFileURL } from 'node:url';
import { config } from './config.js';
import { connectMongo, closeMongo } from './db.js';
import { connectRedis, closeRedis } from './cache.js';
import { productsCache } from './middleware/products-cache.js';
import { router } from './routes/index.js';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json());

  app.get('/health', (req, res) => {
    res.json({ status: 'ok', uptime: process.uptime() });
  });

  // Applies to every URL starting with /products (query string included).
  app.use(productsCache());
  app.use(router);

  app.use((req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  app.use((error, req, res, next) => {
    const status = error.status || 500;
    if (status >= 500) {
      console.error('[api] error:', error);
    }
    res.status(status).json({
      error: status >= 500 ? 'Internal server error' : error.message,
    });
  });

  return app;
}

export async function start() {
  await connectMongo();
  console.log(`[mongo] connected to ${config.mongo.uri}/${config.mongo.dbName}`);
  await connectRedis();

  const app = createApp();
  const server = app.listen(config.port, () => {
    console.log(`[api] listening on http://localhost:${config.port}`);
  });

  const shutdown = async (signal) => {
    console.log(`\n[api] ${signal} received, shutting down`);
    server.close(async () => {
      await closeRedis();
      await closeMongo();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  return server;
}

const isEntryPoint =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntryPoint) {
  start().catch((error) => {
    console.error('[api] failed to start:', error);
    process.exit(1);
  });
}
