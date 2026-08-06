const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { body, validationResult } = require('express-validator');
const { query } = require('../../config/db');
const { authenticate, requireAdmin } = require('../middleware/auth');

// GET /api/residents — list all residents (admin only)
router.get('/', authenticate, requireAdmin, async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT u.id, u.name, u.email, u.phone, u.role, u.is_active, u.created_at,
              f.flat_number, f.floor,
              b.status AS bill_status, b.total_amount, b.paid_amount, b.due_date
        FROM users u
        LEFT JOIN flats f ON f.id = u.flat_id
        LEFT JOIN bills b ON b.id = (
          SELECT b2.id
          FROM bills b2
          JOIN billing_cycles bc ON bc.id = b2.billing_cycle_id
          WHERE b2.flat_id = u.flat_id
          ORDER BY bc.year DESC, bc.month DESC LIMIT 1
        )
        WHERE u.role = 'resident'
        ORDER BY f.flat_number ASC`
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/residents — create new resident (admin only)
router.post('/', authenticate, requireAdmin, [
  body('name').trim().notEmpty(),
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 6 }),
  body('flat_number').isInt({ min: 101, max: 504 }),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { name, email, password, phone, flat_number } = req.body;
  try {
    const { rows: flat } = await query('SELECT id FROM flats WHERE flat_number=$1', [flat_number]);
    if (!flat.length) return res.status(400).json({ error: `Flat ${flat_number} does not exist` });

    const existing = await query('SELECT id FROM users WHERE email=$1', [email]);
    if (existing.rows.length) return res.status(409).json({ error: 'Email already registered' });

    // Check if flat already has an active resident
    const { rows: existingResident } = await query(
      `SELECT id FROM users WHERE flat_id=$1 AND role='resident' AND is_active=true`,
      [flat[0].id]
    );
    if (existingResident.length) {
      return res.status(409).json({ error: `Flat ${flat_number} already has an active resident` });
    }

    const hash = await bcrypt.hash(password, 12);
    const { rows } = await query(
      `INSERT INTO users (name, email, phone, password_hash, role, flat_id)
       VALUES ($1,$2,$3,$4,'resident',$5)
       RETURNING id, name, email, phone, role, flat_id, is_active, created_at`,
      [name, email, phone || null, hash, flat[0].id]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/residents/:id — update resident info (admin only)
router.patch('/:id', authenticate, requireAdmin, [
  body('name').optional().trim().notEmpty(),
  body('email').optional().isEmail().normalizeEmail(),
  body('phone').optional(),
  body('is_active').optional().isBoolean(),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { name, email, phone, is_active } = req.body;
  const fields = [];
  const values = [];
  let i = 1;

  if (name !== undefined)      { fields.push(`name=$${i++}`);      values.push(name); }
  if (email !== undefined)     { fields.push(`email=$${i++}`);     values.push(email); }
  if (phone !== undefined)     { fields.push(`phone=$${i++}`);     values.push(phone); }
  if (is_active !== undefined) { fields.push(`is_active=$${i++}`); values.push(is_active); }

  if (!fields.length) return res.status(400).json({ error: 'No fields to update' });

  values.push(req.params.id);
  try {
    const { rows } = await query(
      `UPDATE users SET ${fields.join(', ')}, updated_at=NOW()
       WHERE id=$${i} AND role='resident'
       RETURNING id, name, email, phone, is_active, flat_id`,
      values
    );
    if (!rows.length) return res.status(404).json({ error: 'Resident not found' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/residents/:id/password — admin resets resident password
router.patch('/:id/password', authenticate, requireAdmin, [
  body('password').isLength({ min: 6 }),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  try {
    const hash = await bcrypt.hash(req.body.password, 12);
    const { rows } = await query(
      `UPDATE users SET password_hash=$1, updated_at=NOW()
       WHERE id=$2 AND role='resident' RETURNING id`,
      [hash, req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Resident not found' });
    res.json({ message: 'Password reset successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/residents/me/profile — resident updates own profile
router.patch('/me/profile', authenticate, [
  body('name').optional().trim().notEmpty(),
  body('phone').optional(),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { name, phone } = req.body;
  const fields = [];
  const values = [];
  let i = 1;
  if (name !== undefined)  { fields.push(`name=$${i++}`);  values.push(name); }
  if (phone !== undefined) { fields.push(`phone=$${i++}`); values.push(phone); }
  if (!fields.length) return res.status(400).json({ error: 'No fields to update' });

  values.push(req.user.id);
  try {
    const { rows } = await query(
      `UPDATE users SET ${fields.join(', ')}, updated_at=NOW()
       WHERE id=$${i} RETURNING id, name, email, phone, role, flat_id`,
      values
    );
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/residents/me/password — resident changes own password
router.patch('/me/password', authenticate, [
  body('currentPassword').notEmpty(),
  body('newPassword').isLength({ min: 6 }),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  try {
    const { rows } = await query('SELECT password_hash FROM users WHERE id=$1', [req.user.id]);
    const valid = await bcrypt.compare(req.body.currentPassword, rows[0].password_hash);
    if (!valid) return res.status(400).json({ error: 'Current password is incorrect' });

    const hash = await bcrypt.hash(req.body.newPassword, 12);
    await query('UPDATE users SET password_hash=$1, updated_at=NOW() WHERE id=$2', [hash, req.user.id]);
    res.json({ message: 'Password updated successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
