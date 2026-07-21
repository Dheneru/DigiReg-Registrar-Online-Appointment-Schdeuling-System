const { Pool, types } = require('pg');

// TIMESTAMP WITHOUT TIME ZONE (OID 1114) — pg's default parser calls new Date(str)
// which uses the Node.js process local timezone (UTC+8 on PH servers), shifting the
// stored UTC value 8h earlier.  Override to always treat these strings as UTC.
types.setTypeParser(1114, val => !val ? null : new Date(val.replace(' ', 'T') + 'Z'));

const pool = new Pool({
  host: process.env.PG_HOST || '127.0.0.1',
  port: process.env.PG_PORT || 5432,
  user: process.env.PG_USER || 'postgres',
  password: process.env.PG_PASSWORD || 'postgres',
  database: process.env.PG_DATABASE || 'registrar_system_pg',

  max: 20,
  min: 2,  // Keep minimum 2 connections ready
  idleTimeoutMillis: 60000,  // Increased idle timeout
  connectionTimeoutMillis: 60000,  // Increased connection timeout to 60 seconds
  maxUses: 7500,  // Recycle connections after 7500 uses
});

// Test connection on startup (non-blocking)
const testConnection = async () => {
  try {
    console.log('Testing PostgreSQL connection...');
    const client = await pool.connect();
    console.log("PostgreSQL Database Connected Successfully");
    client.release();
  } catch (err) {
    console.error("PostgreSQL Connection Error:", err.message);
  }
};

// Run connection test asynchronously without blocking
setImmediate(() => {
  testConnection().catch(err => console.error('Error in testConnection:', err));
});

// Force every connection to use UTC so TIMESTAMP WITHOUT TIME ZONE columns
// are read/written consistently as UTC, regardless of the OS timezone.
pool.on('connect', (client) => {
  client.query("SET TIME ZONE 'UTC'").catch(err =>
    console.error('Failed to set timezone on new pg client:', err.message)
  );
});

// Add error handler to pool
pool.on('error', (err) => {
  console.error('Unexpected error on idle client in pool:', err.message);
});

// Monitor pool size
setInterval(() => {
  console.log(`Pool Stats - idle: ${pool.idleCount}, waiting: ${pool.waitingCount}, total: ${pool.totalCount}`);
}, 30000);

// Export PostgreSQL pool
module.exports = { pool };
