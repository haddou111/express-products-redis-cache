import { connectMongo, closeMongo } from '../db.js';
import { seedProducts } from '../services/seed.js';

try {
  await connectMongo();
  const result = await seedProducts();
  console.log(JSON.stringify(result, null, 2));
} catch (error) {
  console.error('Seed failed:', error.message);
  process.exitCode = 1;
} finally {
  await closeMongo();
}
