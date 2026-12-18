import { createClient } from 'redis';
import { config } from './config.js';

let client;
let available = false;

/**
 * Connect to Redis. The API stays usable without Redis (cache disabled),
 * which keeps local development friendly.
 */
export async function connectRedis() {
  client = createClient({ url: config.redis.url });

  client.on('error', (error) => {
    if (available) {
      console.error('[redis] error:', error.message);
    }
    available = false;
  });

  client.on('ready', () => {
    available = true;
    console.log(`[redis] connected to ${config.redis.url}`);
  });

  client.on('end', () => {
    available = false;
  });

  try {
    await client.connect();
  } catch (error) {
    console.warn(`[redis] unavailable (${error.message}); cache disabled`);
    available = false;
  }

  return client;
}

export function redisClient() {
  return available ? client : null;
}

export async function closeRedis() {
  if (client?.isOpen) {
    await client.quit();
  }
  client = undefined;
  available = false;
}
