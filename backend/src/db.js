const path = require('path');
const fs = require('fs');
const knexLib = require('knex');
const config = require('./config');

function canUseBetterSqlite3() {
  try {
    const BetterSqlite3 = require('better-sqlite3');
    const probe = new BetterSqlite3(':memory:');
    probe.close();
    return true;
  } catch {
    return false;
  }
}

// Fallback to Node's built-in node:sqlite when better-sqlite3's native addon cannot load.
function createNodeSqliteClient() {
  const { DatabaseSync } = require('node:sqlite');
  const ClientBetterSqlite3 = require('knex/lib/dialects/better-sqlite3');

  function wrapConnection(rawDb) {
    return {
      pragma(str) {
        rawDb.exec(`PRAGMA ${str}`);
      },
      prepare(sql) {
        const stmt = rawDb.prepare(sql);
        const reader = stmt.columns().length > 0;
        const normalize = (bindings) => (Array.isArray(bindings) ? bindings : [bindings]).map((v) => (v === undefined ? null : v));
        return {
          reader,
          safeIntegers(v) {
            stmt.setReadBigInts(Boolean(v));
          },
          all(bindings = []) {
            return stmt.all(...normalize(bindings)).map((row) => ({ ...row }));
          },
          run(bindings = []) {
            return stmt.run(...normalize(bindings));
          },
        };
      },
      defaultSafeIntegers(v) {
        rawDb.setReadBigInts(Boolean(v));
      },
      close() {
        rawDb.close();
      },
    };
  }

  return class ClientNodeSqlite extends ClientBetterSqlite3 {
    _driver() {
      return function NodeSqliteDriver(filename, options = {}) {
        return wrapConnection(new DatabaseSync(filename, { readOnly: Boolean(options.readonly) }));
      };
    }
  };
}

let knexConfig;
if (config.databaseUrl) {
  // Return DATE columns as plain "YYYY-MM-DD" text. Otherwise the driver turns
  // them into a JS Date at local midnight, which can shift the day by one.
  require('pg').types.setTypeParser(1082, (v) => v);
  knexConfig = {
    client: 'pg',
    connection: config.databaseUrl,
    pool: { min: 2, max: config.dbPoolMax },
  };
} else {
  const file = path.resolve(config.sqliteFile);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  knexConfig = {
    client: canUseBetterSqlite3() ? 'better-sqlite3' : createNodeSqliteClient(),
    connection: { filename: file },
    useNullAsDefault: true,
    pool: {
      min: 1,
      max: 1,
      afterCreate: (conn, done) => {
        // WAL mode lets many readers work while one writer writes.
        conn.pragma('journal_mode = WAL');
        conn.pragma('synchronous = NORMAL');
        conn.pragma('busy_timeout = 5000');
        conn.pragma('foreign_keys = ON');
        done(null, conn);
      },
    },
  };
}

const db = knexLib(knexConfig);
db.isPg = Boolean(config.databaseUrl);

// JSON helpers so the same code works on SQLite (text) and PostgreSQL (text).
db.toJson = (v) => JSON.stringify(v ?? null);
db.fromJson = (v, fallback = null) => {
  if (v === null || v === undefined || v === '') return fallback;
  if (typeof v !== 'string') return v;
  try {
    return JSON.parse(v);
  } catch {
    return fallback;
  }
};

// Adds a column to an existing table when upgrading an older database.
async function addColumnIfMissing(table, col, fn) {
  if (!(await db.schema.hasColumn(table, col))) await db.schema.alterTable(table, fn);
}

async function ensureSchema() {
  const s = {
    hasTable: (n) => db.schema.hasTable(n),
    createTable: (n, fn) => db.schema.createTable(n, fn),
  };

  if (!(await s.hasTable('users'))) {
    await s.createTable('users', (t) => {
      t.increments('id');
      t.string('name', 120).notNullable();
      t.string('email', 190).notNullable().unique();
      t.string('phone', 20);
      t.string('state', 60);
      t.string('password_hash', 255).notNullable();
      t.string('role', 10).notNullable().defaultTo('user');
      t.boolean('is_blocked').notNullable().defaultTo(false);
      t.timestamp('notif_seen_at').nullable();
      t.timestamp('created_at').notNullable().defaultTo(db.fn.now());
      t.index(['role']);
      t.index(['created_at']);
    });
  }

  if (!(await s.hasTable('tests'))) {
    await s.createTable('tests', (t) => {
      t.increments('id');
      t.string('slug', 120).notNullable().unique();
      t.string('title', 255).notNullable();
      t.string('exam_type', 80).notNullable();
      t.string('kind', 20).notNullable().defaultTo('mock'); // mock | pyq
      t.integer('duration_minutes').notNullable().defaultTo(15);
      t.float('negative_marking').notNullable().defaultTo(0.33);
      t.string('difficulty', 60);
      t.text('tags'); // JSON array
      t.text('description');
      t.boolean('is_published').notNullable().defaultTo(true);
      t.boolean('is_featured').notNullable().defaultTo(true);
      t.integer('sort_order').notNullable().defaultTo(0);
      t.timestamp('created_at').notNullable().defaultTo(db.fn.now());
      t.index(['is_published', 'kind']);
    });
  }

  if (!(await s.hasTable('questions'))) {
    await s.createTable('questions', (t) => {
      t.increments('id');
      t.integer('test_id').notNullable().references('id').inTable('tests').onDelete('CASCADE');
      t.integer('q_num').notNullable().defaultTo(1);
      t.string('exam_ref', 255);
      t.string('subject', 120);
      t.string('topic', 160);
      t.string('level', 20).defaultTo('Moderate');
      t.text('question').notNullable();
      t.text('options').notNullable(); // JSON [{id,text}]
      t.string('correct_answer', 4).notNullable();
      t.text('explanation'); // JSON string[]
      t.text('why_wrong'); // JSON [{option,title,text}]
      t.text('nursing_tip');
      t.text('exam_tip');
      t.text('key_points'); // JSON string[]
      t.index(['test_id', 'q_num']);
    });
  }

  if (!(await s.hasTable('attempts'))) {
    await s.createTable('attempts', (t) => {
      t.increments('id');
      t.integer('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
      t.integer('test_id').notNullable().references('id').inTable('tests').onDelete('CASCADE');
      t.text('answers'); // JSON {questionId: optionId}
      t.text('marked'); // JSON number[]
      t.integer('correct').notNullable();
      t.integer('incorrect').notNullable();
      t.integer('unattempted').notNullable();
      t.integer('total').notNullable();
      t.float('score').notNullable();
      t.integer('accuracy').notNullable();
      t.integer('time_spent').notNullable();
      t.timestamp('created_at').notNullable().defaultTo(db.fn.now());
      t.index(['user_id', 'created_at']);
      t.index(['test_id']);
    });
  }

  // One row per (test, user) with the best score. Makes rank & leaderboard fast.
  if (!(await s.hasTable('test_best'))) {
    await s.createTable('test_best', (t) => {
      t.integer('test_id').notNullable().references('id').inTable('tests').onDelete('CASCADE');
      t.integer('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
      t.float('score').notNullable();
      t.integer('accuracy').notNullable();
      t.integer('time_spent').notNullable();
      t.timestamp('updated_at').notNullable().defaultTo(db.fn.now());
      t.primary(['test_id', 'user_id']);
      t.index(['test_id', 'score', 'time_spent']);
    });
  }

  if (!(await s.hasTable('notes'))) {
    await s.createTable('notes', (t) => {
      t.increments('id');
      t.string('title', 255).notNullable();
      t.string('subject', 120);
      t.string('chapter', 160).notNullable().defaultTo('');
      t.string('category', 20).notNullable().defaultTo('clinical'); // clinical | exam
      t.text('content').notNullable().defaultTo('');
      t.text('key_points'); // JSON string[]
      t.string('pdf_url', 1000).notNullable().defaultTo('');
      t.string('pdf_name', 255).notNullable().defaultTo('');
      t.integer('pdf_size').notNullable().defaultTo(0);
      t.boolean('is_free').notNullable().defaultTo(true);
      t.boolean('is_published').notNullable().defaultTo(true);
      t.integer('sort_order').notNullable().defaultTo(0);
      t.timestamp('created_at').notNullable().defaultTo(db.fn.now());
    });
  } else {
    // Migrate existing notes table safely if upgrading from an older database.
    const addCol = (col, fn) => addColumnIfMissing('notes', col, fn);
    await addCol('chapter', (t) => t.string('chapter', 160).notNullable().defaultTo(''));
    await addCol('pdf_url', (t) => t.string('pdf_url', 1000).notNullable().defaultTo(''));
    await addCol('pdf_name', (t) => t.string('pdf_name', 255).notNullable().defaultTo(''));
    await addCol('pdf_size', (t) => t.integer('pdf_size').notNullable().defaultTo(0));
    await addCol('is_free', (t) => t.boolean('is_free').notNullable().defaultTo(true));
  }

  if (!(await s.hasTable('classes'))) {
    await s.createTable('classes', (t) => {
      t.increments('id');
      t.string('title', 255).notNullable();
      t.string('subject', 120).notNullable().defaultTo('');
      t.string('chapter', 160).notNullable().defaultTo('');
      t.string('instructor', 120).notNullable().defaultTo('');
      t.string('type', 20).notNullable().defaultTo('recorded'); // live | recorded
      t.string('status', 20).notNullable().defaultTo('recorded'); // upcoming | live | recorded
      t.string('video_url', 1000).notNullable();
      t.string('thumbnail_url', 1000).notNullable().defaultTo('');
      t.string('pdf_url', 1000).notNullable().defaultTo('');
      t.string('pdf_name', 255).notNullable().defaultTo('');
      t.text('description').notNullable().defaultTo('');
      t.string('scheduled_at', 40).notNullable().defaultTo('');
      t.integer('duration_minutes').notNullable().defaultTo(0);
      t.boolean('is_free').notNullable().defaultTo(true);
      t.boolean('is_published').notNullable().defaultTo(true);
      t.integer('sort_order').notNullable().defaultTo(0);
      t.timestamp('created_at').notNullable().defaultTo(db.fn.now());
      t.index(['is_published', 'sort_order']);
    });
  }

  // Columns added later (paid content). Safe to run on every start.
  // premium_until = end of the student's paid access, in milliseconds since 1970 (null = free user).
  await addColumnIfMissing('users', 'premium_until', (t) => t.bigInteger('premium_until').nullable());
  await addColumnIfMissing('tests', 'is_free', (t) => t.boolean('is_free').notNullable().defaultTo(true));
  await addColumnIfMissing('questions', 'image_url', (t) => t.string('image_url', 1000).notNullable().defaultTo(''));
  await addColumnIfMissing('classes', 'thumbnail_url', (t) => t.string('thumbnail_url', 1000).notNullable().defaultTo(''));

  if (!(await s.hasTable('jobs'))) {
    await s.createTable('jobs', (t) => {
      t.increments('id');
      t.string('title', 255).notNullable();
      t.string('organization', 190).notNullable();
      t.text('description');
      t.string('location', 120);
      t.string('vacancies', 40);
      t.string('qualification', 255);
      t.string('salary', 120);
      t.date('start_date');
      t.date('last_date');
      t.date('exam_date');
      t.text('links'); // JSON [{label,url}]
      t.text('tags'); // JSON string[]
      t.boolean('is_important').notNullable().defaultTo(false);
      t.boolean('is_published').notNullable().defaultTo(true);
      t.timestamp('created_at').notNullable().defaultTo(db.fn.now());
      t.index(['is_published', 'created_at']);
      t.index(['last_date']);
    });
  }

  if (!(await s.hasTable('notifications'))) {
    await s.createTable('notifications', (t) => {
      t.increments('id');
      t.string('type', 20).notNullable().defaultTo('general'); // job | general | test
      t.string('title', 255).notNullable();
      t.text('message');
      t.string('link', 500);
      t.string('link_label', 80);
      t.integer('job_id').nullable().references('id').inTable('jobs').onDelete('CASCADE');
      t.timestamp('created_at').notNullable().defaultTo(db.fn.now());
      t.index(['created_at']);
    });
  }

  // Online Premium payments (Razorpay). One row per order.
  if (!(await s.hasTable('payments'))) {
    await s.createTable('payments', (t) => {
      t.increments('id');
      t.integer('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
      t.string('plan_id', 40).notNullable();
      t.string('plan_name', 120).notNullable().defaultTo('');
      t.integer('days').notNullable();
      t.integer('amount').notNullable(); // in paise
      t.string('currency', 8).notNullable().defaultTo('INR');
      t.string('order_id', 80).notNullable().unique();
      t.string('payment_id', 80);
      t.string('status', 20).notNullable().defaultTo('created'); // created | paid
      t.timestamp('created_at').notNullable().defaultTo(db.fn.now());
      t.timestamp('paid_at').nullable();
      t.index(['user_id', 'created_at']);
      t.index(['status', 'created_at']);
    });
  }

  if (!(await s.hasTable('settings'))) {
    await s.createTable('settings', (t) => {
      t.string('key', 80).primary();
      t.text('value');
      t.timestamp('updated_at').notNullable().defaultTo(db.fn.now());
    });
  }
}

module.exports = { db, ensureSchema };
