const { pool } = require('../config/db');

const isTruthyActive = (value) => value === true || value === 1 || value === '1';

const requireAdminOrRegistrar = async (req, res, next) => {
  const roleHeader = String(req.headers['x-user-role'] || '').toLowerCase();
  const userId = parseInt(req.headers['x-user-id'], 10);

  if (!['admin', 'registrar'].includes(roleHeader) || !Number.isFinite(userId) || userId <= 0) {
    return res.status(403).json({ success: false, message: 'Admin or registrar access required.' });
  }

  try {
    const result = await pool.query(
      'SELECT role, is_active FROM users WHERE id = $1 LIMIT 1',
      [userId]
    );

    if (result.rows.length === 0) {
      return res.status(403).json({ success: false, message: 'Admin or registrar access required.' });
    }

    const user = result.rows[0];
    const role = String(user.role || '').toLowerCase();
    if (!['admin', 'registrar'].includes(role) || !isTruthyActive(user.is_active)) {
      return res.status(403).json({ success: false, message: 'Admin or registrar access required.' });
    }

    req.staffUserId = userId;
    req.staffRole = role;
    next();
  } catch (err) {
    console.error('[auth] requireAdminOrRegistrar error:', err.message);
    return res.status(500).json({ success: false, message: 'Authorization failed.' });
  }
};

module.exports = requireAdminOrRegistrar;
