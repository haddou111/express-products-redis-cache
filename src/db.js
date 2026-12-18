import { MongoClient } from 'mongodb';
import { config } from './config.js';

let client;
let collection;

/**
 * Connect to MongoDB, create the unique index used by the seed upserts
 * and return the products collection.
 */
export async function connectMongo() {
  client = new MongoClient(config.mongo.uri, { serverSelectionTimeoutMS: 5000 });
  await client.connect();
  const db = client.db(config.mongo.dbName);
  collection = db.collection(config.mongo.collectionName);
  await collection.createIndex({ id: 1 }, { unique: true });
  return collection;
}

export function productsCollection() {
  if (!collection) {
    throw new Error('MongoDB is not connected yet');
  }
  return collection;
}

export async function closeMongo() {
  await client?.close();
  client = undefined;
  collection = undefined;
}
