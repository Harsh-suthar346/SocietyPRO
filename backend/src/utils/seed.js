require('dotenv').config();
const bcrypt = require('bcryptjs');
const { query, pool } = require('../../config/db');

const residents = [
  { flat: 101, name: 'Anil Patel',    email: 'anil.patel@example.com',    phone: '9876543101' },
  { flat: 102, name: 'Beena Shah',    email: 'beena.shah@example.com',    phone: '9876543102' },
  { flat: 103, name: 'Chetan Mehta',  email: 'chetan.mehta@example.com',  phone: '9876543103' },
  { flat: 104, name: 'Divya Joshi',   email: 'divya.joshi@example.com',   phone: '9876543104' },
  { flat: 201, name: 'Esha Gupta',    email: 'esha.gupta@example.com',    phone: '9876543201' },
  { flat: 202, name: 'Farhan Kumar',  email: 'farhan.kumar@example.com',  phone: '9876543202' },
  { flat: 203, name: 'Geeta Singh',   email: 'geeta.singh@example.com',   phone: '9876543203' },
  { flat: 204, name: 'Harish Rao',    email: 'harish.rao@example.com',    phone: '9876543204' },
  { flat: 301, name: 'Indira Nair',   email: 'indira.nair@example.com',   phone: '9876543301' },
  { flat: 302, name: 'Jayesh Sharma', email: 'resident302@example.com',   phone: '9876543302' },
  { flat: 303, name: 'Kavita Verma',  email: 'kavita.verma@example.com',  phone: '9876543303' },
  { flat: 304, name: 'Lokesh Mishra', email: 'lokesh.mishra@example.com', phone: '9876543304' },
  { flat: 401, name: 'Meera Reddy',   email: 'meera.reddy@example.com',   phone: '9876543401' },
  { flat: 402, name: 'Naveen Pillai', email: 'naveen.pillai@example.com', phone: '9876543402' },
  { flat: 403, name: 'Omkar Iyer',    email: 'omkar.iyer@example.com',    phone: '9876543403' },
  { flat: 404, name: 'Priya Das',     email: 'priya.das@example.com',     phone: '9876543404' },
  { flat: 501, name: 'Qureshi Bose',  email: 'qureshi.bose@example.com',  phone: '9876543501' },
  { flat: 502, name: 'Rekha Roy',     email: 'rekha.roy@example.com',     phone: '9876543502' },
  { flat: 503, name: 'Suresh Sen',    email: 'suresh.sen@example.com',    phone: '9876543503' },
  { flat: 504, name: 'Tanvi Ghosh',   email: 'tanvi.ghosh@example.com',   phone: '9876543504' },
];

async function seed() {
  console.log('🌱 Seeding database...');

  // Admin user
  const adminHash = await bcrypt.hash('admin1234', 12);
  await query(
    `INSERT INTO users (name, email, phone, password_hash, role)
     VALUES ('Admin Chairman', 'admin@sunriseheights.in', '9800000001', $1, 'admin')
     ON CONFLICT (email) DO NOTHING`,
    [adminHash]
  );
  console.log('✅ Admin user created: admin@sunriseheights.in / admin1234');

  // Resident users
  const resHash = await bcrypt.hash('res1234', 12);
  for (const r of residents) {
    const { rows: flat } = await query('SELECT id FROM flats WHERE flat_number=$1', [r.flat]);
    if (!flat.length) { console.warn(`⚠️  Flat ${r.flat} not found — skipping`); continue; }
    await query(
      `INSERT INTO users (name, email, phone, password_hash, role, flat_id)
       VALUES ($1,$2,$3,$4,'resident',$5)
       ON CONFLICT (email) DO NOTHING`,
      [r.name, r.email, r.phone, resHash, flat[0].id]
    );
  }
  console.log('✅ 20 resident users created (password: res1234)');

  // Billing cycle for current month
  const now   = new Date();
  const month = now.getMonth() + 1;
  const year  = now.getFullYear();
  const dueDay = new Date(year, month - 1, 10);

  const adminRes = await query(`SELECT id FROM users WHERE email='admin@sunriseheights.in'`);
  const adminId  = adminRes.rows[0]?.id;

  await query(
    `INSERT INTO billing_cycles (month, year, base_amount, due_date, generated_by)
     VALUES ($1,$2,4500,$3,$4) ON CONFLICT (month,year) DO NOTHING`,
    [month, year, dueDay.toISOString().split('T')[0], adminId]
  );

  const { rows: [cycle] } = await query('SELECT id FROM billing_cycles WHERE month=$1 AND year=$2', [month, year]);
  if (!cycle) { console.warn('⚠️  Could not create billing cycle'); await pool.end(); return; }

  // Sample levy
  await query(
    `INSERT INTO special_levies (billing_cycle_id, name, amount, scope, created_by)
     VALUES ($1,'Festival Fund',500,'all',$2) ON CONFLICT DO NOTHING`,
    [cycle.id, adminId]
  );

  // Bills for all flats with mixed statuses
  const { rows: flats } = await query('SELECT id, flat_number FROM flats ORDER BY flat_number');
  const paidFlats    = flats.filter((_,i) => i % 3 !== 2);
  const pendingFlats = flats.filter((_,i) => i % 3 === 2);

  for (const flat of flats) {
    await query(
      `INSERT INTO bills (billing_cycle_id, flat_id, base_amount, levy_amount, due_date)
       VALUES ($1,$2,4500,500,$3) ON CONFLICT (billing_cycle_id, flat_id) DO NOTHING`,
      [cycle.id, flat.id, dueDay.toISOString().split('T')[0]]
    );
  }

  // Mark paid flats
  for (const flat of paidFlats) {
    await query(
      `UPDATE bills SET paid_amount=5000, status='paid' WHERE billing_cycle_id=$1 AND flat_id=$2`,
      [cycle.id, flat.id]
    );
  }

  console.log(`✅ Billing cycle ${month}/${year} created with ${paidFlats.length} paid, ${pendingFlats.length} pending`);
  console.log('\n🎉 Seed complete!\n');
  console.log('Login credentials:');
  console.log('  Admin:    admin@sunriseheights.in  / admin1234');
  console.log('  Resident: resident302@example.com  / res1234\n');

  await pool.end();
}

seed().catch(err => { console.error('Seed failed:', err); process.exit(1); });
