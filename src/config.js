import { fileURLToPath } from 'node:url';
import path from 'node:path';

// Load .env when present (Node >= 20.12). Missing file is not an error.
try {
  process.loadEnvFile(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.env'));
} catch {
  // No .env file: rely on real environment variables / defaults.
}

const int = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export const config = {
  port: int(process.env.PORT, 3000),
  mongo: {
    uri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017',
    dbName: process.env.MONGODB_DB || 'products_db',
    collectionName: process.env.MONGODB_COLLECTION || 'products',
  },
  redis: {
    url: process.env.REDIS_URL || 'redis://127.0.0.1:6379',
    ttl: int(process.env.CACHE_TTL, 60),
  },
  dummyjsonUrl: process.env.DUMMYJSON_URL || 'https://dummyjson.com/products?limit=0',
  products: {
    defaultLimit: 30,
    maxLimit: 100,
  },
};
