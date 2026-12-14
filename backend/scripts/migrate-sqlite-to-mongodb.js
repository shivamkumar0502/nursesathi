#!/usr/bin/env node
/**
 * Copies the local SQLite NurseSathi tables into the dedicated MongoDB
 * database. Dry-run by default. Pass --apply to write.
 *
 * Safety:
 * - refuses PostgreSQL as a source;
 * - only permits the target database named "nursesathi";
 * - refuses a target that already contains collections;
 * - verifies inserted document counts;
 * - on an insertion error, drops only collections created by this run.
 */
require('dotenv').config();
const { MongoClient } = require('mongodb');
const { db } = require('../src/db');

const APPLY = process.argv.includes('--apply');
const TARGET_NAME = process.env.MONGODB_DATABASE || 'nursesathi';
const URI = process.env.MONGODB_URI;

async function main() {
  if (db.isPg) throw new Error('Source is PostgreSQL, not SQLite. This migration script only copies the local SQLite database.');
  if (!URI) throw new Error('MONGODB_URI is missing from backend/.env.');
  if (TARGET_NAME !== 'nursesathi') throw new Error('Safety stop: MONGODB_DATABASE must be exactly "nursesathi".');
  if (!process.env.MONGODB_DATABASE) console.warn('[migration] MONGODB_DATABASE is unset; defaulting to nursesathi.');

  const tableRows = await db.raw("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'");
  const tableNames = tableRows.map((row) => row.name);
  const source = [];

  for (const name of tableNames) {
    const rows = await db(name).select('*');
    source.push({ name, rows });
  }

  const sourceTotal = source.reduce((sum, table) => sum + table.rows.length, 0);
  console.log(JSON.stringify({
    mode: APPLY ? 'APPLY' : 'DRY RUN (no MongoDB writes)',
    source: 'local SQLite',
    targetDatabase: TARGET_NAME,
    tables: source.map(({ name, rows }) => ({ collection: name, documents: rows.length })),
    totalDocuments: sourceTotal,
  }, null, 2));

  if (!APPLY) {
    console.log('\nNo data was written. Review the counts, then run with --apply to copy.');
    return;
  }

  const client = new MongoClient(URI, {
    serverSelectionTimeoutMS: Number(process.env.MONGODB_SERVER_SELECTION_TIMEOUT_MS || 10000),
    retryWrites: true,
  });
  const createdCollections = [];

  try {
    await client.connect();
    const target = client.db(TARGET_NAME);
    const existing = await target.listCollections({}, { nameOnly: true }).toArray();
    if (existing.length) {
      throw new Error(`Safety stop: target database already has collections: ${existing.map((x) => x.name).join(', ')}. No writes performed.`);
    }

    const copied = [];
    for (const { name, rows } of source) {
      if (!rows.length) continue;
      const documents = rows.map((row) => {
        const doc = { ...row };
        // Preserve the SQL primary key as MongoDB's stable _id and retain
        // the original id/key field for compatibility during route migration.
        if (doc.id !== undefined && doc.id !== null) doc._id = doc.id;
        else if (doc.key !== undefined && doc.key !== null) doc._id = doc.key;
        return doc;
      });

      const collection = target.collection(name);
      // Track before insertMany because ordered inserts can partially succeed.
      createdCollections.push(name);
      await collection.insertMany(documents, { ordered: true });
      const actual = await collection.countDocuments();
      if (actual !== documents.length) {
        throw new Error(`Count mismatch for ${name}: source=${documents.length}, target=${actual}`);
      }
      copied.push({ collection: name, documents: actual });
    }

    console.log(JSON.stringify({
      result: 'success',
      targetDatabase: TARGET_NAME,
      copied,
      totalDocuments: copied.reduce((sum, item) => sum + item.documents, 0),
      verified: true,
    }, null, 2));
  } catch (error) {
    // The target was confirmed empty before writes, so these collections
    // were created by this run only. Clean up partial output on failure.
    const target = client.db(TARGET_NAME);
    for (const name of createdCollections.reverse()) {
      try { await target.collection(name).drop(); } catch { /* best-effort rollback */ }
    }
    throw error;
  } finally {
    await client.close();
  }
}

main()
  .catch((error) => {
    console.error('[migration] stopped:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.destroy();
  });
