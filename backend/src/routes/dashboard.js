const router = require('express').Router();
const { query } = require('../../config/db');
const { authenticate, requireAdmin } = require('../middleware/auth');

// GET /api/dashboard?month=6&year=2025
router.get('/', authenticate, requireAdmin, async (req, res) => {
  const month = parseInt(req.query.month) || new Date().getMonth() + 1;
  const year  = parseInt(req.query.year)  || new Date().getFullYear();
  try {
    // Cycle summary
    const { rows: summary } = await query(
      'SELECT * FROM v_cycle_summary WHERE month=$1 AND year=$2', [month, year]
    );

    // All 20 flats with bill status for this cycle
    const { rows: flats } = await query(`
      SELECT
        f.flat_number, f.floor, f.unit,
        u.name AS resident_name, u.phone, u.email,
        b.id AS bill_id, b.status, b.total_amount, b.paid_amount,
        b.base_amount, b.levy_amount, b.due_date
      FROM flats f
      LEFT JOIN users u ON u.flat_id=f.id AND u.role='resident'
      LEFT JOIN billing_cycles bc ON bc.month=$1 AND bc.year=$2
      LEFT JOIN bills b ON b.flat_id=f.id AND b.billing_cycle_id=bc.id
      ORDER BY f.floor, f.unit
    `, [month, year]);

    // Recent payments (last 10)
    const { rows: recent } = await query(`
      SELECT p.id, p.amount, p.mode, p.paid_at, p.reference_no,
             f.flat_number, u.name AS resident_name, r.serial_no
      FROM payments p
      JOIN flats f ON f.id=p.flat_id
      LEFT JOIN users u ON u.flat_id=f.id AND u.role='resident'
      LEFT JOIN receipts r ON r.payment_id=p.id
      ORDER BY p.paid_at DESC LIMIT 10
    `);

    res.json({ summary: summary[0] || {}, flats, recentPayments: recent, month, year });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/dashboard/years  — available billing years
router.get('/years', authenticate, async (req, res) => {
  const { rows } = await query(
    'SELECT DISTINCT year FROM billing_cycles ORDER BY year DESC'
  );
  res.json(rows.map(r => r.year));
});

module.exports = router;
