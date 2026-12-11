const jwt = require('jsonwebtoken');
const db = require('../config/db');

function auth(req, res, next) {
  const t = (req.headers.authorization || '').replace('Bearer ', '');
  try {
    req.user = jwt.verify(t, process.env.JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ success: false, message: 'Unauthorized' });
  }
}

auth.requireAdmin = async (req, res, next) => {
  try {
    const r = await db.query('SELECT role FROM users WHERE id=$1', [req.user.id]);
    const role = r.rows[0]?.role;
    if (role !== 'ADMIN') {
      return res.status(403).json({ success: false, message: 'Administrator access required' });
    }
    req.user.role = role;
    next();
  } catch (err) {
    console.error('[RBAC Error]', err.message);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

module.exports = auth;
