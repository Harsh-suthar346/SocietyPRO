const jwt = require('jsonwebtoken');
const { query } = require('../../config/db');

const authenticate = async (req, res, next) => {
  try {
    const auth = req.headers.authorization;
    if (!auth || !auth.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'No token provided' });
    }
    const token = auth.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const { rows } = await query('SELECT id, name, email, role, flat_id FROM users WHERE id=$1 AND is_active=true', [decoded.id]);
    if (!rows.length) return res.status(401).json({ error: 'User not found' });
    req.user = rows[0];
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
};

const requireAdmin = (req, res, next) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  next();
};

const requireOwnerOrAdmin = (req, res, next) => {
  const flatId = parseInt(req.params.flatId || req.params.id);
  if (req.user.role === 'admin') return next();
  if (req.user.flat_id === flatId) return next();
  return res.status(403).json({ error: 'Access denied' });
};

const requireGuardOrAdmin = (req, res, next) => {
  if (req.user.role !== 'admin' && req.user.role !== 'guard') {
    return res.status(403).json({ error: 'Guard or Admin access required' });
  }
  next();
};

module.exports = { authenticate, requireAdmin, requireOwnerOrAdmin, requireGuardOrAdmin };
