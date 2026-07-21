require('dotenv').config();
const { pool } = require('./config/db');

async function check() {
  try {
    const result = await pool.query(
      "SELECT id, reference_number, status, claiming_deadline, updated_at FROM appointments WHERE status = 'for_claiming' OR claiming_deadline IS NOT NULL ORDER BY updated_at DESC LIMIT 10"
    );
    console.log('for_claiming / has deadline rows:');
    result.rows.forEach(r => console.log(JSON.stringify(r)));

    const latest = await pool.query(
      "SELECT id, reference_number, status, claiming_deadline, updated_at FROM appointments ORDER BY updated_at DESC LIMIT 5"
    );
    console.log('\nMost recently updated:');
    latest.rows.forEach(r => console.log(JSON.stringify(r)));
  } catch (e) {
    console.error('ERROR:', e.message);
  } finally {
    process.exit(0);
  }
}
check();
