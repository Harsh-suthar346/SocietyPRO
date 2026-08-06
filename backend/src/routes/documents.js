const router = require('express').Router();
const multer = require('multer');
const path   = require('path');
const fs     = require('fs');
const { query } = require('../../config/db');
const { authenticate, requireAdmin } = require('../middleware/auth');

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(process.env.UPLOAD_DIR || './uploads', 'documents');
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}-${safe}`);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: (parseInt(process.env.MAX_FILE_SIZE_MB) || 10) * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['.pdf', '.jpg', '.jpeg', '.png', '.xlsx', '.docx'];
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, allowed.includes(ext));
  },
});

// GET /api/documents
router.get('/', authenticate, async (req, res) => {
  const { category, year, month } = req.query;
  let sql = `SELECT d.*, u.name AS uploaded_by_name FROM documents d
             LEFT JOIN users u ON u.id=d.uploaded_by WHERE 1=1`;
  const params = [];

  if (req.user.role !== 'admin') { sql += ` AND d.is_public=true`; }
  if (category) { params.push(category); sql += ` AND d.category=$${params.length}`; }
  if (year)     { params.push(year);     sql += ` AND d.year=$${params.length}`; }
  if (month)    { params.push(month);    sql += ` AND d.month=$${params.length}`; }

  sql += ' ORDER BY d.created_at DESC';
  const { rows } = await query(sql, params);
  res.json(rows);
});

// POST /api/documents
router.post('/', authenticate, requireAdmin, upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  const { name, category, month, year, is_public } = req.body;
  const filePath = `/uploads/documents/${req.file.filename}`;
  const { rows } = await query(
    `INSERT INTO documents (name, category, file_path, file_size, month, year, uploaded_by, is_public)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [name, category || 'notice', filePath, req.file.size,
     month || null, year || null, req.user.id, is_public !== 'false']
  );
  res.status(201).json(rows[0]);
});

// DELETE /api/documents/:id
router.delete('/:id', authenticate, requireAdmin, async (req, res) => {
  const { rows } = await query('SELECT file_path FROM documents WHERE id=$1', [req.params.id]);
  if (!rows.length) return res.status(404).json({ error: 'Not found' });
  await query('DELETE FROM documents WHERE id=$1', [req.params.id]);
  // Delete file from disk
  try { fs.unlinkSync(path.join(__dirname, '../../', rows[0].file_path)); } catch {}
  res.json({ message: 'Deleted' });
});

module.exports = router;
