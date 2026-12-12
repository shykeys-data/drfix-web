// Creates the tables, loads the starter catalogue and the first admin account.
// Run once after deploy:  npm run migrate   (DirectAdmin: Node.js app > Run JS script > migrate)
// Safe to run again: tables use IF NOT EXISTS and seed rows use INSERT IGNORE.
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    multipleStatements: true,
    charset: 'utf8mb4'
  });
  for (const file of ['schema.sql', 'seed.sql']) {
    await conn.query(fs.readFileSync(path.join(__dirname, '..', 'sql', file), 'utf8'));
    console.log(`Ran ${file}`);
  }
  const [[{ n }]] = await conn.query('SELECT COUNT(*) AS n FROM admins');
  if (n === 0) {
    const email = (process.env.ADMIN_EMAIL || '').toLowerCase();
    const pass = process.env.ADMIN_INITIAL_PASSWORD || '';
    if (!email || pass.length < 12) {
      console.log('No admin created: set ADMIN_EMAIL and ADMIN_INITIAL_PASSWORD (12+ characters), then run again.');
    } else {
      await conn.query('INSERT INTO admins (email, password_hash) VALUES (?, ?)', [email, await bcrypt.hash(pass, 12)]);
      console.log(`Admin created for ${email}. Remove ADMIN_INITIAL_PASSWORD from the environment now.`);
    }
  }
  await conn.end();
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
