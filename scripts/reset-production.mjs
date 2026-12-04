import fs from 'fs';
import path from 'path';
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';

// Load .env.local if present
const envPath = path.join(process.cwd(), '.env.local');
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

async function main() {
  const host = process.env.MYSQL_HOST || process.env.DB_HOST || 'localhost';
  const port = Number(process.env.MYSQL_PORT || process.env.DB_PORT || 3306);
  const user = process.env.MYSQL_USER || process.env.DB_USER || 'root';
  const password = process.env.MYSQL_PASSWORD || process.env.DB_PASSWORD || '';
  const database = process.env.MYSQL_DATABASE || process.env.DB_NAME || 'kgn_associates';

  console.log(`Connecting to MySQL ${user}@${host}:${port}/${database}...`);
  const conn = await mysql.createConnection({
    host,
    port,
    user,
    password,
    database,
    connectTimeout: 10000,
  });

  try {
    for (const tbl of ['assignments', 'valuations', 'users']) {
      try {
        const [res] = await conn.query(`DELETE FROM ${tbl}`);
        console.log(`Cleared ${tbl}: ${res.affectedRows} row(s) removed.`);
      } catch (e) {
        console.warn(`Skipped ${tbl}: ${e.message}`);
      }
    }

    const adminHash = await bcrypt.hash('Kgn@#7707', 10);
    await conn.query(
      `INSERT INTO users (id, username, email, password, first_name, last_name, phone_number, role, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        'user_admin_1',
        'admin',
        'kgn@admin.com',
        adminHash,
        'KGN',
        'Admin',
        '+91 98765 43210',
        'admin',
        'active',
      ]
    );
    console.log('Inserted single admin account: kgn@admin.com');

    const uploadsDir = path.join(process.cwd(), 'public', 'uploads');
    if (fs.existsSync(uploadsDir)) {
      for (const entry of fs.readdirSync(uploadsDir)) {
        fs.rmSync(path.join(uploadsDir, entry), { recursive: true, force: true });
      }
      console.log('Cleared public/uploads/');
    }
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error('Reset failed:', err.message);
  process.exit(1);
});

