import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { query } from '@/lib/mysql';
import memoryStore from '@/lib/memoryStore';
import { hashPassword } from '@/lib/auth';
import { verifyAdminPassword } from '@/lib/adminAuth';

async function runProductionReset() {
  const summary = {
    assignmentsRemoved: 0,
    valuationsRemoved: 0,
    usersRemoved: 0,
    uploadsRemoved: 0,
    mysqlReset: false,
    adminEmail: 'kgn@admin.com',
  };

  try {
    for (const [tbl, key] of [
      ['assignments', 'assignmentsRemoved'],
      ['valuations', 'valuationsRemoved'],
      ['users', 'usersRemoved'],
    ]) {
      try {
        const res = await query(`DELETE FROM ${tbl}`);
        summary[key] = Number(res?.affectedRows || 0);
      } catch (e) {
        console.warn(`[Reset ${tbl}]:`, e.message);
      }
    }

    const adminHash = await hashPassword('Kgn@#7707');
    await query(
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
    summary.mysqlReset = true;
  } catch (e) {
    console.warn('[MySQL Reset Notice]:', e.message);
  }

  // Also reset in-memory store
  const adminHashMem = await hashPassword('Kgn@#7707');
  memoryStore.users = [
    {
      id: 'user_admin_1',
      _id: 'user_admin_1',
      username: 'admin',
      email: 'kgn@admin.com',
      password: adminHashMem,
      first_name: 'KGN',
      last_name: 'Admin',
      phone_number: '+91 98765 43210',
      role: 'admin',
      status: 'active',
    },
  ];
  memoryStore.valuations = [];
  memoryStore.assignments = [];

  // Clear public/uploads if writable
  try {
    const uploadsDir = path.join(process.cwd(), 'public', 'uploads');
    if (fs.existsSync(uploadsDir)) {
      const entries = fs.readdirSync(uploadsDir);
      for (const entry of entries) {
        fs.rmSync(path.join(uploadsDir, entry), { recursive: true, force: true });
        summary.uploadsRemoved += 1;
      }
    }
  } catch (_) {}

  return summary;
}

export async function GET(req) {
  const { searchParams } = new URL(req.url);
  const password = searchParams.get('password') || req.headers.get('x-admin-password') || '';

  if (!password) {
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>KGN Production Database Reset</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #f8fafc; color: #0f172a; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 16px; }
    .card { width: 100%; max-width: 420px; background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 24px; box-shadow: 0 10px 30px rgba(15,23,42,0.08); }
    h1 { margin: 0 0 8px; font-size: 1.15rem; color: #b91c1c; }
    p { margin: 0 0 18px; font-size: 0.88rem; color: #475569; line-height: 1.5; }
    label { display: block; font-size: 0.82rem; font-weight: 600; margin-bottom: 6px; }
    input { width: 100%; box-sizing: border-box; padding: 10px 12px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 0.92rem; margin-bottom: 14px; }
    button { width: 100%; padding: 11px 16px; border: none; border-radius: 8px; background: #dc2626; color: #fff; font-weight: 700; font-size: 0.92rem; cursor: pointer; }
    button:disabled { opacity: 0.6; cursor: wait; }
    pre { margin-top: 16px; padding: 12px; border-radius: 8px; background: #f1f5f9; font-size: 0.8rem; overflow-x: auto; display: none; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Clean Production Database</h1>
    <p>This will permanently delete all employees, valuations, allotted cases, and uploaded PDFs, leaving only <strong>kgn@admin.com</strong>.</p>
    <form id="resetForm">
      <label for="pwd">Admin Password</label>
      <input id="pwd" type="password" placeholder="Enter admin password" required />
      <button id="btn" type="submit">Clean Database Now</button>
    </form>
    <pre id="out"></pre>
  </div>
  <script>
    const form = document.getElementById('resetForm');
    const out = document.getElementById('out');
    const btn = document.getElementById('btn');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!confirm('Are you sure? This will delete ALL production data except kgn@admin.com!')) return;
      btn.disabled = true;
      btn.textContent = 'Cleaning...';
      out.style.display = 'block';
      out.textContent = 'Processing...';
      try {
        const res = await fetch('/api/admin/reset-production', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password: document.getElementById('pwd').value }),
        });
        const data = await res.json();
        out.textContent = JSON.stringify(data, null, 2);
      } catch (err) {
        out.textContent = 'Error: ' + err.message;
      } finally {
        btn.disabled = false;
        btn.textContent = 'Clean Database Now';
      }
    });
  </script>
</body>
</html>`;
    return new NextResponse(html, {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    });
  }

  const ok = await verifyAdminPassword(password);
  if (!ok) {
    return NextResponse.json({ error: 'Invalid admin password' }, { status: 403 });
  }

  const summary = await runProductionReset();
  return NextResponse.json({
    success: true,
    message: 'Production database cleaned. Only kgn@admin.com remains.',
    summary,
  });
}

export async function POST(req) {
  try {
    const body = await req.json().catch(() => ({}));
    const password = body.password || req.headers.get('x-admin-password') || '';
    const ok = await verifyAdminPassword(password);
    if (!ok) {
      return NextResponse.json({ error: 'Invalid admin password' }, { status: 403 });
    }
    const summary = await runProductionReset();
    return NextResponse.json({
      success: true,
      message: 'Production database cleaned. Only kgn@admin.com remains.',
      summary,
    });
  } catch (err) {
    return NextResponse.json({ error: err.message || 'Reset failed' }, { status: 500 });
  }
}

