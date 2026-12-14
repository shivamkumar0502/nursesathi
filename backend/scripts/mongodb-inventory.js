#!/usr/bin/env node
/**
 * Read-only MongoDB inventory.
 * Prints collection names, estimated counts, index definitions and field names.
 * Never prints document values or personal data.
 */
require('dotenv').config();
const { MongoClient } = require('mongodb');

const uri = process.env.MONGODB_URI;
const databaseName = process.env.MONGODB_DATABASE || 'nursesathi';

if (!uri) {
  console.error('[inventory] MONGODB_URI is required in backend/.env');
  process.exit(1);
}

async function main() {
  const client = new MongoClient(uri, {
    maxPoolSize: 2,
    minPoolSize: 0,
    serverSelectionTimeoutMS: Number(process.env.MONGODB_SERVER_SELECTION_TIMEOUT_MS || 10000),
    readPreference: 'secondaryPreferred',
  });

  try {
    await client.connect();
    const db = client.db(databaseName);
    const collections = await db.listCollections({}, { nameOnly: true }).toArray();
    const report = [];

    for (const { name } of collections) {
      const collection = db.collection(name);
      const [estimatedDocuments, indexes, fieldSample] = await Promise.all([
        collection.estimatedDocumentCount(),
        collection.listIndexes().toArray(),
        collection.aggregate([
          { $limit: 1 },
          { $project: { _id: 0, fieldNames: { $map: {
            input: { $objectToArray: '$$ROOT' }, as: 'entry', in: '$$entry.k'
          } } } },
        ], { readPreference: 'secondaryPreferred' }).next(),
      ]);

      report.push({
        name,
        estimatedDocuments,
        indexes: indexes.map(({ name: indexName, key, unique, sparse }) => ({
          name: indexName,
          key,
          ...(unique ? { unique } : {}),
          ...(sparse ? { sparse } : {}),
        })),
        fieldNames: (fieldSample?.fieldNames || []).sort(),
      });
    }

    console.log(JSON.stringify({
      database: databaseName,
      mode: 'read-only; no documents modified',
      collections: report,
    }, null, 2));
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error('[inventory] failed:', error.message);
  process.exitCode = 1;
});
