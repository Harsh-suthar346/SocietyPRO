require('dotenv').config();
const { query } = require('./config/db');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

async function testSignup() {
  console.log('--- RUNNING AUTO-TEST FOR SIGNUP FLOW ---');
  const flat_number = 302;
  const email = `autotest_${Date.now()}@example.com`;
  const password = 'password123';
  const name = 'Automated Test Resident';

  // 1. Get flat
  const { rows: flat } = await query('SELECT id FROM flats WHERE flat_number=$1', [flat_number]);
  console.log('1. Flat lookup:', flat[0]);

  // 2. Hash password & insert
  const hash = await bcrypt.hash(password, 12);
  const { rows } = await query(
    `INSERT INTO users (name, email, phone, password_hash, role, flat_id)
     VALUES ($1,$2,'9998887776',$3,'resident',$4) RETURNING id, name, email, role, flat_id`,
    [name, email, hash, flat[0].id]
  );
  console.log('2. Inserted user row:', rows[0]);

  if (!rows[0] || !rows[0].id) {
    throw new Error('User ID is null or missing after signup!');
  }

  // 3. Issue token
  const token = jwt.sign({ id: rows[0].id }, process.env.JWT_SECRET || 'secret');
  console.log('3. JWT Token generated successfully:', token.slice(0, 20) + '...');

  // 4. Query /me user profile
  const { rows: me } = await query(
    `SELECT u.id, u.name, u.email, u.phone, u.role, u.flat_id, f.flat_number
     FROM users u LEFT JOIN flats f ON f.id=u.flat_id WHERE u.id=$1`,
    [rows[0].id]
  );
  console.log('4. Auth /me profile query result:', me[0]);

  if (me[0] && me[0].id === rows[0].id && me[0].email === email && me[0].flat_number === flat_number) {
    console.log('\n========================================');
    console.log('✅ SIGNUP AUTO-TEST PASSED 100% PERFECTLY!');
    console.log('========================================\n');
  } else {
    throw new Error('Validation failed!');
  }
}

testSignup()
  .then(() => process.exit(0))
  .catch(err => {
    console.error('❌ AUTO-TEST FAILED:', err);
    process.exit(1);
  });
