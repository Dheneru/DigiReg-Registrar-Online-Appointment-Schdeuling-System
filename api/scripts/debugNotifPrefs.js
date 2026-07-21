const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const { pool } = require('../config/db');

async function main() {
  const userId = Number(process.argv[2] || 3);
  const result = await pool.query(
    `SELECT u.id, u.email, unp.status_updates, unp.ready_pickup, unp.updated_at
     FROM users u
     LEFT JOIN user_notification_preferences unp ON unp.user_id = u.id
     WHERE u.id = $1`,
    [userId]
  );

  console.log(JSON.stringify(result.rows, null, 2));
}

main()
  .catch((err) => {
    console.error('debugNotifPrefs error:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
