const express = require('express');
const { body } = require('express-validator');
const { getClient, query } = require('../../config/db');
const { authenticate, requireGuardOrAdmin } = require('../middleware/auth');
const router = express.Router();

// GET /api/visitors
// Guards/Admins see all visitors for the day. Residents see their own.
router.get('/', authenticate, async (req, res) => {
  try {
    let sql = `
      SELECT v.*, f.flat_number, u.name as recorded_by_name 
      FROM visitors v 
      JOIN flats f ON f.id = v.flat_id
      LEFT JOIN users u ON u.id = v.recorded_by
      WHERE 1=1
    `;
    const params = [];
    
    if (req.user.role === 'resident') {
      sql += ` AND v.flat_id = $1`;
      params.push(req.user.flat_id);
    } else {
      // Guard/Admin defaults to showing recent/today's visitors
      sql += ` AND (v.created_at >= CURRENT_DATE OR v.status IN ('expected', 'in'))`;
    }
    
    sql += ` ORDER BY v.created_at DESC`;
    
    const { rows } = await query(sql, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/visitors (Guard/Admin records new visitor)
router.post('/', authenticate, requireGuardOrAdmin, [
  body('flat_id').isInt(),
  body('visitor_name').isString().notEmpty(),
  body('visitor_phone').optional().isString(),
  body('purpose').optional().isString(),
  body('status').isIn(['expected', 'in', 'out', 'rejected']).default('in'),
], async (req, res) => {
  const { flat_id, visitor_name, visitor_phone, purpose, status } = req.body;
  const entry_time = status === 'in' ? new Date() : null;
  const expected_time = status === 'expected' ? new Date() : null;

  try {
    const { rows: [visitor] } = await query(
      `INSERT INTO visitors (flat_id, visitor_name, visitor_phone, purpose, status, entry_time, expected_time, recorded_by) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [flat_id, visitor_name, visitor_phone, purpose, status, entry_time, expected_time, req.user.id]
    );
    res.status(201).json(visitor);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/visitors/:id/status (Guard updates status)
router.put('/:id/status', authenticate, requireGuardOrAdmin, [
  body('status').isIn(['in', 'out', 'rejected']),
], async (req, res) => {
  const { status } = req.body;
  try {
    let updateSql = `UPDATE visitors SET status = $1, recorded_by = $2`;
    let params = [status, req.user.id];
    let pIdx = 3;

    if (status === 'in') {
      updateSql += `, entry_time = COALESCE(entry_time, NOW())`;
    } else if (status === 'out') {
      updateSql += `, exit_time = COALESCE(exit_time, NOW())`;
    }

    updateSql += ` WHERE id = $${pIdx} RETURNING *`;
    params.push(req.params.id);

    const { rows: [visitor] } = await query(updateSql, params);
    if (!visitor) return res.status(404).json({ error: 'Visitor not found' });
    
    res.json(visitor);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
