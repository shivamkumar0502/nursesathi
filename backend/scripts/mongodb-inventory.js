#!/usr/bin/env node
/**
 * Read-only MongoDB schema inventory.
 * Reports collection names, document counts, index definitions and field names.
 * Never prints document values, credentials, emails, or other record contents.
 */
require('dotenv').config();
const { MongoClient } = require('mongodb');

const uri = process.env.MONGODB_URI;
const databaseName = process.env.MONGODB_DATABASE || 'nursesathi';

if (!uri) {
  console.error('[inventory] MONGODB_URI is required in backend/.env');
  process.exit(1);
}

function safeFieldNames(document) {
  return Object.keys(document || {})
    .filter((key) => !key.startsWith('__'))
    .sort();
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

    console.log(JSON.stringify({
      database: databaseName,
      mode: 'read-only inventory; no documents modified',
      collections: await Promise.all(collections.map(async ({ name }) => {
        const collection = db.collection(name);
        const [count, indexes, sample] = await Promise.all([
          collection.estimatedDocumentCount(),
          collection.listIndexes().toArray(),
          collection.findOne({}, {
            projection: { _id: 1 },
            readPreference: 'secondaryPreferred',
          }),
        ]);

        // Retrieve field names only, never values. Projection is deliberately
        // limited to _id; field discovery is omitted unless the user opts in
        // to running a separate local inspection after reviewing the schema.
        return {
          name,
          estimatedDocuments: count,
          indexes: indexes.map(({ name: indexName, key, unique, sparse }) => ({
            name: indexName,
            key,
            ...(unique ? { unique } : {}),
            ...(sparse ? { sparse } : {}),
          })),
          hasDocuments: Boolean(sample),
          fieldNames: safeFieldNames(sample),
        };
      })),
    }, null, 2));
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error('[inventory] failed:', error.message);
  process.exitCode = 1;
});
