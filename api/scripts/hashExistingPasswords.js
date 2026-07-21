const { Client } = require('pg');
const bcrypt = require('bcryptjs');
const path = require('path');

// Load environment variables
require('dotenv').config({ path: path.join(__dirname, '../.env') });

// Direct database connection
const getConnection = async () => {
  const client = new Client({
    host: process.env.PG_HOST || '127.0.0.1',
    port: process.env.PG_PORT || 5432,
    user: process.env.PG_USER || 'postgres',
    password: process.env.PG_PASSWORD || 'postgres',
    database: process.env.PG_DATABASE || 'registrar_system_pg',
    connectionTimeoutMillis: 10000,
  });
  await client.connect();
  return client;
};

const hashExistingPasswords = async () => {
  let client;
  try {
    client = await getConnection();
    
    console.log('🔍 Fetching all users with plain text passwords...');
    
    // Get all users
    const result = await client.query('SELECT id, email, password FROM users WHERE password IS NOT NULL');
    const users = result.rows;
    
    console.log(`Found ${users.length} users to process\n`);
    
    let hashedCount = 0;
    let alreadyHashedCount = 0;
    
    for (const user of users) {
      // Check if password is already hashed (bcrypt hashes start with $2a$, $2b$, or $2y$)
      if (user.password.startsWith('$2a$') || user.password.startsWith('$2b$') || user.password.startsWith('$2y$')) {
        console.log(`✓ User ${user.id} (${user.email}) - Already hashed`);
        alreadyHashedCount++;
      } else {
        // Hash the plain text password
        const hashedPassword = await bcrypt.hash(user.password, 10);
        
        // Update the database
        await client.query(
          'UPDATE users SET password = $1 WHERE id = $2',
          [hashedPassword, user.id]
        );
        
        console.log(`✓ User ${user.id} (${user.email}) - Hashed successfully`);
        hashedCount++;
      }
    }
    
    console.log(`\n✅ Migration complete!`);
    console.log(`   - Newly hashed: ${hashedCount}`);
    console.log(`   - Already hashed: ${alreadyHashedCount}`);
    console.log(`   - Total processed: ${users.length}`);
    
    process.exit(0);
  } catch (err) {
    console.error('❌ Error hashing passwords:', err.message);
    process.exit(1);
  } finally {
    if (client) await client.end().catch(e => console.error('Error closing connection:', e.message));
  }
};

// Run the migration
console.log('🔐 Starting password hashing migration...\n');
hashExistingPasswords();
