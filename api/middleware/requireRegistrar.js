const { pool } = require('../config/db');

const isTruthyActive = (value) => value === true || value === 1 || value === '1';

const requireRegistrar = async (req, res, next) => {
  const roleHeader = String(req.headers['x-user-role'] || '').toLowerCase();
  const userId = parseInt(req.headers['x-user-id'], 10);

  if (roleHeader !== 'registrar' || !Number.isFinite(userId) || userId <= 0) {
    return res.status(403).json({ success: false, message: 'Registrar access required.' });
  }

  try {
    const result = await pool.query(
      'SELECT role, is_active FROM users WHERE id = $1 LIMIT 1',
      [userId]
    );

    if (result.rows.length === 0) {
      return res.status(403).json({ success: false, message: 'Registrar access required.' });
    }

    const user = result.rows[0];
    if (String(user.role || '').toLowerCase() !== 'registrar' || !isTruthyActive(user.is_active)) {
      return res.status(403).json({ success: false, message: 'Registrar access required.' });
    }

    req.registrarUserId = userId;
    next();
  } catch (err) {
    console.error('[auth] requireRegistrar error:', err.message);
    return res.status(500).json({ success: false, message: 'Authorization failed.' });
  }
};

module.exports = requireRegistrar;
