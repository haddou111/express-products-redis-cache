import { performance } from 'node:perf_hooks';
import { config } from '../config.js';
import { redisClient } from '../cache.js';

const CACHE_PREFIX = 'cache:';
const PRODUCTS_PREFIX = '/products';

/**
 * URL-based cache for every request whose URL starts with /products.
 *
 * - HIT: the JSON body is served from Redis.
 * - MISS: the route handler queries MongoDB, the response is then stored
 *   in Redis for `CACHE_TTL` seconds.
 *
 * Every /products response receives `cache` and `duration` (milliseconds).
 */
export function productsCache() {
  return async function cacheMiddleware(req, res, next) {
    if (!req.originalUrl.startsWith(PRODUCTS_PREFIX)) {
      return next();
    }

    const startedAt = performance.now();
    const key = `${CACHE_PREFIX}${req.originalUrl}`;
    const redis = redisClient();

    res.locals.cacheKey = key;

    if (redis) {
      try {
        const cached = await redis.get(key);
        if (cached) {
          const payload = JSON.parse(cached);
          const duration = round(performance.now() - startedAt);
          res.set('X-Cache', 'HIT');
          return res.json({ ...payload, cache: 'HIT', duration });
        }
      } catch (error) {
        console.warn(`[cache] read failed for ${key}: ${error.message}`);
      }
    }

    // Wrap res.json so the route handler stays cache-agnostic.
    const json = res.json.bind(res);
    res.json = async (body) => {
      const duration = round(performance.now() - startedAt);
      const payload = { ...body };
      delete payload.cache;
      delete payload.duration;

      const response = { ...payload, cache: 'MISS', duration };
      res.set('X-Cache', 'MISS');

      const activeRedis = redisClient();
      if (activeRedis && res.statusCode >= 200 && res.statusCode < 300) {
        try {
          await activeRedis.set(key, JSON.stringify(payload), { EX: config.redis.ttl });
        } catch (error) {
          console.warn(`[cache] write failed for ${key}: ${error.message}`);
        }
      }

      return json(response);
    };

    return next();
  };
}

/** Remove every cached /products URL (used after seeding). */
export async function clearProductsCache() {
  const redis = redisClient();
  if (!redis) {
    return 0;
  }

  let deleted = 0;
  for await (const keys of redis.scanIterator({ MATCH: `${CACHE_PREFIX}${PRODUCTS_PREFIX}*`, COUNT: 100 })) {
    const batch = Array.isArray(keys) ? keys : [keys];
    if (batch.length > 0) {
      deleted += await redis.del(batch);
    }
  }
  return deleted;
}

function round(value) {
  return Math.round(value * 100) / 100;
}
