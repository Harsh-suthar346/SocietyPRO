// receipts.js
const router = require('express').Router();
const path   = require('path');
const fs     = require('fs');
const { query } = require('../../config/db');
const { authenticate } = require('../middleware/auth');

// GET /api/receipts  — own receipts (resident) or all (admin)
router.get('/', authenticate, async (req, res) => {
  let sql = `
    SELECT r.*, f.flat_number, f.floor
    FROM receipts r
    JOIN flats f ON f.id=r.flat_id
    WHERE 1=1
  `;
  const params = [];
  if (req.user.role !== 'admin') {
    params.push(req.user.flat_id);
    sql += ` AND r.flat_id=$${params.length}`;
  }
  sql += ' ORDER BY r.generated_at DESC';
  const { rows } = await query(sql, params);
  res.json(rows);
});

// GET /api/receipts/:id/download
router.get('/:id/download', authenticate, async (req, res) => {
  const { rows } = await query('SELECT * FROM receipts WHERE id=$1', [req.params.id]);
  if (!rows.length) return res.status(404).json({ error: 'Receipt not found' });
  const receipt = rows[0];

  if (req.user.role !== 'admin' && req.user.flat_id !== receipt.flat_id)
    return res.status(403).json({ error: 'Access denied' });

  const fullPath = path.join(__dirname, '../../', receipt.pdf_path);
  if (!fs.existsSync(fullPath)) return res.status(404).json({ error: 'PDF file not found' });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${receipt.serial_no}.pdf"`);
  fs.createReadStream(fullPath).pipe(res);
});

module.exports = router;
