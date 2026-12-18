import { productsCollection } from '../db.js';
import { config } from '../config.js';

const CHUNK_SIZE = 500;

/**
 * Fetch every product from dummyjson and upsert it by its `id`.
 * Existing documents are left untouched ($setOnInsert), so running the
 * seed twice never duplicates nor overwrites data.
 */
export async function seedProducts() {
  const response = await fetch(config.dummyjsonUrl, {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(30_000),
  });

  if (!response.ok) {
    throw new Error(`dummyjson responded with HTTP ${response.status}`);
  }

  const data = await response.json();
  const products = Array.isArray(data.products) ? data.products : [];

  if (products.length === 0) {
    throw new Error('dummyjson returned no products');
  }

  const collection = productsCollection();
  let inserted = 0;
  let existing = 0;

  for (let i = 0; i < products.length; i += CHUNK_SIZE) {
    const chunk = products.slice(i, i + CHUNK_SIZE);
    const operations = chunk.map((product) => ({
      updateOne: {
        filter: { id: product.id },
        update: { $setOnInsert: product },
        upsert: true,
      },
    }));

    const result = await collection.bulkWrite(operations, { ordered: false });
    inserted += result.upsertedCount;
    existing += result.matchedCount;
  }

  const total = await collection.countDocuments();

  return {
    fetched: products.length,
    inserted,
    existing,
    total,
  };
}
