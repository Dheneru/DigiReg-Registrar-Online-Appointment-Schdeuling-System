const { pool } = require('../config/db');

// Ensure settings table + default rows exist
const ensureTable = async () => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS system_settings (
      key   VARCHAR(100) PRIMARY KEY,
      value TEXT,
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);
  await pool.query(`
    INSERT INTO system_settings (key, value) VALUES
      ('gcash_number',      '0917-123-4567'),
      ('gcash_name',        'Juan D. Registrar'),
      ('bdo_number',        '1234-5678-9012'),
      ('bdo_name',          'PHINMA UPang Registrar Office'),
      ('registrar_email',   'registrar@upang.edu.ph'),
      ('registrar_phone',   '(075) 123-4567'),
      ('registrar_mobile',  '0917-000-0000'),
      ('auto_no_show_grace_minutes', '30')
    ON CONFLICT (key) DO NOTHING
  `);
};

// Run once on module load
ensureTable().catch(err => console.error('[settings] Table init error:', err.message));

// GET /api/settings  — public (students need it too)
exports.getSettings = async (req, res) => {
  try {
    const result = await pool.query('SELECT key, value FROM system_settings ORDER BY key');
    const settings = {};
    result.rows.forEach(r => { settings[r.key] = r.value; });
    res.json({ success: true, settings });
  } catch (err) {
    console.error('[settings] getSettings error:', err.message);
    res.status(500).json({ success: false, message: 'Failed to load settings.' });
  }
};

// PUT /api/settings  — registrar only (checked by caller via role guard)
exports.updateSettings = async (req, res) => {
  const allowed = [
    'gcash_number',
    'gcash_name',
    'bdo_number',
    'bdo_name',
    'registrar_email',
    'registrar_phone',
    'registrar_mobile',
    'auto_no_show_grace_minutes'
  ];
  try {
    const updates = Object.entries(req.body).filter(([k]) => allowed.includes(k));
    if (updates.length === 0)
      return res.status(400).json({ success: false, message: 'No valid settings provided.' });

    for (const [key, value] of updates) {
      await pool.query(
        `INSERT INTO system_settings (key, value, updated_at)
         VALUES ($1, $2, NOW())
         ON CONFLICT (key) DO UPDATE SET value = $2, updated_at = NOW()`,
        [key, value]
      );
    }
    res.json({ success: true, message: 'Settings saved.' });
  } catch (err) {
    console.error('[settings] updateSettings error:', err.message);
    res.status(500).json({ success: false, message: 'Failed to save settings.' });
  }
};
