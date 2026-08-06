const express = require('express');
const { body } = require('express-validator');
const { query } = require('../../config/db');
const { authenticate, requireAdmin } = require('../middleware/auth');
const router = express.Router();

// GET /api/expenses
router.get('/', authenticate, async (req, res) => {
  try {
    const { rows } = await query(`
      SELECT e.*, u.name as recorded_by_name 
      FROM expenses e 
      LEFT JOIN users u ON u.id = e.recorded_by 
      ORDER BY e.date_incurred DESC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/expenses/summary
router.get('/summary', authenticate, async (req, res) => {
  try {
    // Basic category breakdown for the current year
    const { rows } = await query(`
      SELECT category, SUM(amount) as total
      FROM expenses 
      WHERE EXTRACT(YEAR FROM date_incurred) = EXTRACT(YEAR FROM CURRENT_DATE)
      GROUP BY category
      ORDER BY total DESC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/expenses
router.post('/', authenticate, requireAdmin, [
  body('title').isString().notEmpty(),
  body('amount').isFloat({ min: 1 }),
  body('category').isString().notEmpty(),
  body('date_incurred').isDate()
], async (req, res) => {
  const { title, amount, category, date_incurred } = req.body;
  try {
    const { rows: [expense] } = await query(
      `INSERT INTO expenses (title, amount, category, date_incurred, recorded_by)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [title, amount, category, date_incurred, req.user.id]
    );
    res.status(201).json(expense);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/expenses/:id
router.delete('/:id', authenticate, requireAdmin, async (req, res) => {
  try {
    await query(`DELETE FROM expenses WHERE id=$1`, [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
