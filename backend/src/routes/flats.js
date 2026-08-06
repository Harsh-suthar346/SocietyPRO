const router = require('express').Router();
const { query } = require('../../config/db');
const { authenticate, requireAdmin } = require('../middleware/auth');

// GET /api/flats
router.get('/', authenticate, async (req, res) => {
  const { rows } = await query(
    `SELECT f.*, u.name AS resident_name, u.email, u.phone
     FROM flats f LEFT JOIN users u ON u.flat_id=f.id AND u.role='resident'
     ORDER BY f.floor, f.unit`
  );
  res.json(rows);
});

// GET /api/flats/:flatNumber
router.get('/:flatNumber', authenticate, async (req, res) => {
  const { rows } = await query(
    `SELECT f.*, u.name AS resident_name, u.email, u.phone, u.id AS user_id
     FROM flats f LEFT JOIN users u ON u.flat_id=f.id AND u.role='resident'
     WHERE f.flat_number=$1`,
    [req.params.flatNumber]
  );
  if (!rows.length) return res.status(404).json({ error: 'Flat not found' });

  const flat = rows[0];
  // Residents can only see their own flat
  if (req.user.role !== 'admin' && req.user.flat_id !== flat.id)
    return res.status(403).json({ error: 'Access denied' });

  res.json(flat);
});

// PATCH /api/flats/:flatNumber  (admin: update notes/area)
router.patch('/:flatNumber', authenticate, requireAdmin, async (req, res) => {
  const { area_sqft, notes } = req.body;
  const { rows } = await query(
    `UPDATE flats SET area_sqft=$1, notes=$2 WHERE flat_number=$3 RETURNING *`,
    [area_sqft, notes, req.params.flatNumber]
  );
  res.json(rows[0]);
});

module.exports = router;
