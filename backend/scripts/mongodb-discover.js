#!/usr/bin/env node
/**
 * Read-only MongoDB cluster discovery.
 * Lists accessible database/collection names, estimated counts and field names.
 * Does not print document values and does not modify data.
 */
require('dotenv').config();
const { MongoClient } = require('mongodb');

const uri = process.env.MONGODB_URI;
const selectedDatabase = process.env.MONGODB_DATABASE || '';

if (!uri) {
  console.error('[db:discover] MONGODB_URI is required in backend/.env');
  process.exit(1);
}

const client = new MongoClient(uri, {
  maxPoolSize: 2,
  minPoolSize: 0,
  serverSelectionTimeoutMS: Number(process.env.MONGODB_SERVER_SELECTION_TIMEOUT_MS || 10000),
  readPreference: 'secondaryPreferred',
});

async function inspectDatabase(db) {
  const collections = await db.listCollections({}, { nameOnly: true }).toArray();
  const result = [];

  for (const { name } of collections) {
    const collection = db.collection(name);
    const [estimatedDocuments, indexes, sample] = await Promise.all([
      collection.estimatedDocumentCount(),
      collection.listIndexes().toArray(),
      collection.aggregate([
        { $limit: 1 },
        { $project: {
          _id: 0,
          fieldNames: {
            $map: { input: { $objectToArray: '$$ROOT' }, as: 'entry', in: '$$entry.k' },
          },
        } },
      ], { readPreference: 'secondaryPreferred' }).next(),
    ]);

    result.push({
      name,
      estimatedDocuments,
      indexes: indexes.map(({ name: indexName, key, unique, sparse }) => ({
        name: indexName,
        key,
        ...(unique ? { unique } : {}),
        ...(sparse ? { sparse } : {}),
      })),
      fieldNames: (sample?.fieldNames || []).sort(),
    });
  }

  return result;
}

async function main() {
  try {
    await client.connect();
    let databaseNames = [];
    let discoveryMode = 'cluster-wide';

    try {
      const response = await client.db('admin').admin().listDatabases({ nameOnly: true });
      databaseNames = response.databases
        .map((database) => database.name)
        .filter((name) => !['admin', 'local', 'config'].includes(name));
    } catch (error) {
      discoveryMode = 'selected-database-fallback';
      if (!selectedDatabase) throw error;
      databaseNames = [selectedDatabase];
      console.warn('[db:discover] Cluster listing permission unavailable; checking MONGODB_DATABASE only.');
    }

    if (selectedDatabase && !databaseNames.includes(selectedDatabase)) {
      databaseNames.push(selectedDatabase);
    }

    const databases = [];
    for (const name of [...new Set(databaseNames)]) {
      databases.push({
        name,
        collections: await inspectDatabase(client.db(name)),
      });
    }

    console.log(JSON.stringify({
      mode: 'read-only; no documents modified',
      discoveryMode,
      selectedDatabase: selectedDatabase || null,
      databases,
    }, null, 2));
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error('[db:discover] failed:', error.message);
  process.exitCode = 1;
});
