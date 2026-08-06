require('dotenv').config();
const fs   = require('fs');
const path = require('path');
const { pool, getClient, getMode } = require('../../config/db');

async function migrate() {
  const client = await getClient();
  const mode = getMode();

  try {
    const rawSql = fs.readFileSync(path.join(__dirname, '../../schema.sql'), 'utf8');
    console.log(`🗄️  Running schema migration (${mode.toUpperCase()} mode)...`);

    if (mode === 'sqlite') {
      // Clean PostgreSQL specific constructs for SQLite
      let sql = rawSql
        .replace(/CREATE EXTENSION[^\n]*;/gi, '')
        .replace(/CREATE TYPE[^\n]*;/gi, '')
        .replace(/SERIAL PRIMARY KEY/gi, 'INTEGER PRIMARY KEY AUTOINCREMENT')
        .replace(/UUID PRIMARY KEY DEFAULT gen_random_uuid\(\)/gi, "TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-a' || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6))))")
        .replace(/UUID PRIMARY KEY/gi, "TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-a' || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6))))")
        .replace(/TIMESTAMPTZ/gi, 'DATETIME')
        .replace(/NUMERIC\(\d+,\d+\)/gi, 'REAL')
        .replace(/SMALLINT/gi, 'INTEGER')
        .replace(/user_role/gi, 'TEXT')
        .replace(/levy_scope/gi, 'TEXT')
        .replace(/bill_status/gi, 'TEXT')
        .replace(/payment_mode/gi, 'TEXT')
        .replace(/doc_category/gi, 'TEXT')
        .replace(/reminder_channel/gi, 'TEXT')
        .replace(/GENERATED ALWAYS AS \([^\)]+\) STORED/gi, '')
        .replace(/CREATE OR REPLACE FUNCTION[\s\S]*?LANGUAGE plpgsql;/gi, '')
        .replace(/CREATE TRIGGER[\s\S]*?FOR EACH ROW[^\n]*;/gi, '')
        .replace(/CREATE VIEW[\s\S]*?;/gi, '');

      // Execute statements individually
      const statements = sql
        .split(';')
        .map(s => s.trim())
        .filter(s => s.length > 0);

      for (const stmt of statements) {
        try {
          await client.query(stmt);
        } catch (e) {
          // Ignore duplicate insert errors on re-run
          if (!e.message.includes('UNIQUE constraint failed') && !e.message.includes('already exists')) {
            console.warn('Migration stmt note:', e.message);
          }
        }
      }
    } else {
      await client.query(rawSql);
    }

    console.log('✅ Schema applied successfully');
  } catch (err) {
    console.error('❌ Migration failed:', err.message);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

migrate();
