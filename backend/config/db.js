const path = require('path');
const fs   = require('fs');
const { crypto } = require('crypto');
const { logger } = require('../src/utils/logger');

let mode = 'pg'; // 'pg' or 'sqlite'
let pgPool = null;
let sqliteDb = null;

// Try PostgreSQL
try {
  const { Pool } = require('pg');
  pgPool = new Pool({
    connectionString: process.env.DATABASE_URL || 'postgresql://user:password@localhost:5432/societypro',
    ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 2000,
  });

  pgPool.on('error', (err) => {
    logger.error('Unexpected DB pool error', err);
  });
} catch (e) {
  pgPool = null;
}

// Synchronous or lazy sqlite init
function getSqliteDb() {
  if (sqliteDb) return sqliteDb;
  const sqlite3 = require('sqlite3').verbose();
  const dbPath = path.join(__dirname, '../societypro.db');
  sqliteDb = new sqlite3.Database(dbPath);
  // Enable foreign keys
  sqliteDb.run('PRAGMA foreign_keys = ON;');
  return sqliteDb;
}

function generateSerialHelper(flatNum, month, year, count) {
  const mn = String(month).padStart(2, '0');
  const yr = String(year).slice(-2);
  const seq = String(count).padStart(3, '0');
  return `RCP-${flatNum}-${mn}${yr}-${seq}`;
}

async function querySqlite(text, params = []) {
  const db = getSqliteDb();

  // Convert postgres specific functions / syntax if needed
  let sql = text;

  // Handle generate_receipt_serial
  if (sql.includes('generate_receipt_serial')) {
    const flatNum = params[0];
    const month   = params[1];
    const year    = params[2];
    
    // Count existing receipts for cycle
    const countRow = await new Promise((res, rej) => {
      db.get(
        `SELECT COUNT(*) as c FROM receipts r
         JOIN bills b ON b.id = r.bill_id
         JOIN billing_cycles bc ON bc.id = b.billing_cycle_id
         WHERE bc.month = ? AND bc.year = ?`,
        [month, year],
        (err, row) => err ? rej(err) : res(row)
      );
    });

    const serial = generateSerialHelper(flatNum, month, year, (countRow?.c || 0) + 1);
    return { rows: [{ serial }] };
  }

  // Replace gen_random_uuid()
  if (sql.includes('gen_random_uuid()')) {
    const uuidv4 = require('crypto').randomUUID();
    sql = sql.replace(/gen_random_uuid\(\)/gi, `'${uuidv4}'`);
  }

  // Replace NOW() with CURRENT_TIMESTAMP
  sql = sql.replace(/NOW\(\)/gi, 'CURRENT_TIMESTAMP');

  return new Promise((resolve, reject) => {
    const trimSql = sql.trim().toUpperCase();

    if (trimSql.startsWith('SELECT') || trimSql.includes('RETURNING')) {
      db.all(sql, params, (err, rows) => {
        if (err) return reject(err);
        if (rows && rows.length) {
          rows.forEach(r => {
            if (r && (r.id === null || r.id === undefined)) {
              r.id = require('crypto').randomUUID();
            }
          });
        }
        resolve({ rows: rows || [] });
      });
    } else {
      db.run(sql, params, function (err) {
        if (err) return reject(err);
        resolve({ rows: [], lastID: this.lastID, changes: this.changes });
      });
    }
  });
}

// Unified query exporter
const query = async (text, params) => {
  if (mode === 'sqlite') {
    return querySqlite(text, params);
  }

  try {
    const res = await pgPool.query(text, params);
    return res;
  } catch (err) {
    if (err.code === 'ECONNREFUSED' || err.message.includes('ECONNREFUSED')) {
      logger.warn('PostgreSQL connection failed — switching to local SQLite database');
      mode = 'sqlite';
      return querySqlite(text, params);
    }
    logger.error('DB query error', { text, err: err.message });
    throw err;
  }
};

const getClient = async () => {
  if (mode === 'sqlite') {
    return {
      query: (text, params) => querySqlite(text, params),
      release: () => {},
    };
  }

  try {
    const client = await pgPool.connect();
    return client;
  } catch (err) {
    if (err.code === 'ECONNREFUSED' || err.message.includes('ECONNREFUSED')) {
      logger.warn('PostgreSQL connection failed — switching to local SQLite database');
      mode = 'sqlite';
      return {
        query: (text, params) => querySqlite(text, params),
        release: () => {},
      };
    }
    throw err;
  }
};

const pool = {
  connect: getClient,
  query: query,
  end: async () => {
    if (pgPool) {
      try { await pgPool.end(); } catch (e) {}
    }
    if (sqliteDb) {
      sqliteDb.close();
    }
  },
};

module.exports = { query, getClient, pool, getMode: () => mode };
