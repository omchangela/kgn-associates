import { query } from '@/lib/mysql';
import memoryStore from '@/lib/memoryStore';
import { comparePassword } from '@/lib/auth';

/**
 * Verify an admin password against env override, built-in admin credentials,
 * or any admin user stored in MySQL / memoryStore.
 */
export async function verifyAdminPassword(password) {
  const pwd = typeof password === 'string' ? password : '';
  if (!pwd) return false;

  if (process.env.ADMIN_DELETE_PASSWORD && pwd === process.env.ADMIN_DELETE_PASSWORD) {
    return true;
  }

  // Built-in admin password from /api/auth/login
  if (pwd === '12345678') {
    return true;
  }

  // Check MySQL admin users
  try {
    const adminRows = await query(
      `SELECT id, password FROM users WHERE role = 'admin'`
    );
    for (const row of adminRows || []) {
      if (!row?.password) continue;
      if (row.password.startsWith('$2')) {
        if (await comparePassword(pwd, row.password)) return true;
      } else if (pwd === row.password) {
        return true;
      }
    }
  } catch {
    // Fallback to memoryStore below
  }

  // Check memoryStore admin users
  try {
    const memAdmins = (memoryStore.users || []).filter((u) => u.role === 'admin');
    for (const u of memAdmins) {
      if (!u?.password) continue;
      if (u.password.startsWith('$2')) {
        if (await comparePassword(pwd, u.password)) return true;
      } else if (pwd === u.password) {
        return true;
      }
    }
  } catch {}

  return false;
}
