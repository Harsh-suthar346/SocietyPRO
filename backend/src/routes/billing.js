const router = require('express').Router();
const { query, getClient } = require('../../config/db');
const { authenticate, requireAdmin } = require('../middleware/auth');
const { body, validationResult } = require('express-validator');

// GET /api/billing/cycles
router.get('/cycles', authenticate, async (req, res) => {
  const { rows } = await query(
    'SELECT * FROM billing_cycles ORDER BY year DESC, month DESC LIMIT 24'
  );
  res.json(rows);
});

// GET /api/billing/my-bill — fetches active unpaid bill for resident
router.get('/my-bill', authenticate, async (req, res) => {
  if (req.user.role !== 'resident') return res.status(403).json({ error: 'Resident only' });
  const { rows } = await query(
    `SELECT b.*, bc.month, bc.year, f.flat_number,
            CASE WHEN b.due_date < CURRENT_DATE AND b.status != 'paid' THEN true ELSE false END AS is_overdue,
            CASE WHEN b.due_date < CURRENT_DATE AND b.status != 'paid' THEN (CURRENT_DATE - b.due_date) ELSE 0 END AS days_overdue
     FROM bills b 
     JOIN billing_cycles bc ON bc.id=b.billing_cycle_id 
     JOIN flats f ON f.id=b.flat_id
     WHERE b.flat_id=$1 AND b.status != 'paid' 
     ORDER BY bc.year DESC, bc.month DESC LIMIT 1`,
    [req.user.flat_id]
  );
  res.json(rows.length ? rows[0] : null);
});


// POST /api/billing/generate  — generate bills for all 20 flats
router.post('/generate', authenticate, requireAdmin, [
  body('month').isInt({ min: 1, max: 12 }),
  body('year').isInt({ min: 2020, max: 2100 }),
  body('base_amount').isFloat({ min: 1 }),
  body('due_date').isISO8601(),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { month, year, base_amount, due_date, note } = req.body;
  const client = await getClient();
  try {
    await client.query('BEGIN');

    // Create or get billing cycle
    const cycleRes = await client.query(
      `INSERT INTO billing_cycles (month, year, base_amount, due_date, generated_by)
       VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (month, year) DO UPDATE SET base_amount=$3, due_date=$4
       RETURNING *`,
      [month, year, base_amount, due_date, req.user.id]
    );
    const cycle = cycleRes.rows[0];

    // Compute levy totals per flat
    const levyRes = await client.query(
      `SELECT sl.scope, sl.scope_value, SUM(sl.amount) AS levy_sum
       FROM special_levies sl WHERE sl.billing_cycle_id=$1
       GROUP BY sl.scope, sl.scope_value`,
      [cycle.id]
    );

    // Get all flats
    const { rows: flats } = await client.query('SELECT id, floor, flat_number FROM flats');

    const billsInserted = [];
    for (const flat of flats) {
      let levyTotal = 0;
      for (const lv of levyRes.rows) {
        if (lv.scope === 'all') levyTotal += parseFloat(lv.levy_sum);
        else if (lv.scope === 'floor' && lv.scope_value === flat.floor) levyTotal += parseFloat(lv.levy_sum);
        else if (lv.scope === 'flat' && lv.scope_value === flat.flat_number) levyTotal += parseFloat(lv.levy_sum);
      }
      const billRes = await client.query(
        `INSERT INTO bills (billing_cycle_id, flat_id, base_amount, levy_amount, due_date)
         VALUES ($1,$2,$3,$4,$5)
         ON CONFLICT (billing_cycle_id, flat_id) DO UPDATE
           SET base_amount=$3, levy_amount=$4, due_date=$5
         RETURNING *`,
        [cycle.id, flat.id, base_amount, levyTotal, due_date]
      );
      billsInserted.push(billRes.rows[0]);
    }

    await client.query('COMMIT');
    res.status(201).json({ cycle, billsGenerated: billsInserted.length });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// GET /api/billing/:cycleId/bills
router.get('/:cycleId/bills', authenticate, async (req, res) => {
  const { rows } = await query(
    `SELECT b.*, f.flat_number, f.floor, f.unit,
            u.name AS resident_name, u.phone, u.email
     FROM bills b
     JOIN flats f ON f.id=b.flat_id
     LEFT JOIN users u ON u.flat_id=f.id AND u.role='resident'
     WHERE b.billing_cycle_id=$1
     ORDER BY f.floor, f.unit`,
    [req.params.cycleId]
  );
  res.json(rows);
});

// GET /api/billing/levies/:cycleId
router.get('/levies/:cycleId', authenticate, async (req, res) => {
  const { rows } = await query(
    'SELECT * FROM special_levies WHERE billing_cycle_id=$1 ORDER BY created_at DESC',
    [req.params.cycleId]
  );
  res.json(rows);
});

// POST /api/billing/levies
router.post('/levies', authenticate, requireAdmin, [
  body('billing_cycle_id').isInt(),
  body('name').trim().notEmpty(),
  body('amount').isFloat({ min: 0.01 }),
  body('scope').isIn(['all', 'floor', 'flat']),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { billing_cycle_id, name, amount, scope, scope_value } = req.body;
  const { rows } = await query(
    `INSERT INTO special_levies (billing_cycle_id, name, amount, scope, scope_value, created_by)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [billing_cycle_id, name, amount, scope, scope_value || null, req.user.id]
  );
  res.status(201).json(rows[0]);
});

// DELETE /api/billing/levies/:id
router.delete('/levies/:id', authenticate, requireAdmin, async (req, res) => {
  await query('DELETE FROM special_levies WHERE id=$1', [req.params.id]);
  res.json({ message: 'Levy deleted' });
});

module.exports = router;
