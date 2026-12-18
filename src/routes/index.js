import { Router } from 'express';
import { productsCollection } from '../db.js';
import { seedProducts } from '../services/seed.js';
import { clearProductsCache } from '../middleware/products-cache.js';
import { config } from '../config.js';

export const router = Router();

/**
 * GET|POST /seed/products
 * Load all dummyjson products into MongoDB, skipping ids that already exist.
 * Cached /products pages are invalidated afterwards.
 */
async function seedHandler(req, res, next) {
  try {
    const result = await seedProducts();
    const invalidated = await clearProductsCache();

    res.json({
      message: 'Products seeded',
      ...result,
      cacheInvalidated: invalidated,
    });
  } catch (error) {
    next(error);
  }
}

router.get('/seed/products', seedHandler);
router.post('/seed/products', seedHandler);

/**
 * GET /products?limit=30&skip=0
 * Paginated products read from MongoDB (cached in Redis by full URL).
 */
router.get('/products', async (req, res, next) => {
  try {
    const limit = parseInteger(req.query.limit, config.products.defaultLimit, 'limit');
    const skip = parseInteger(req.query.skip, 0, 'skip');

    if (limit < 1 || limit > config.products.maxLimit) {
      return res.status(400).json({
        error: `limit must be between 1 and ${config.products.maxLimit}`,
      });
    }

    if (skip < 0) {
      return res.status(400).json({ error: 'skip must be greater than or equal to 0' });
    }

    const collection = productsCollection();
    const [products, total] = await Promise.all([
      collection
        .find({}, { projection: { _id: 0 } })
        .sort({ id: 1 })
        .skip(skip)
        .limit(limit)
        .toArray(),
      collection.countDocuments(),
    ]);

    res.json({ products, total, limit, skip });
  } catch (error) {
    next(error);
  }
});

function parseInteger(value, fallback, name) {
  if (value === undefined) {
    return fallback;
  }

  if (Array.isArray(value) || !/^\d+$/.test(String(value))) {
    throw Object.assign(new Error(`${name} must be a positive integer`), { status: 400 });
  }

  return Number.parseInt(value, 10);
}
