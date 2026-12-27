// Isolated-test setup: seed the harness's e2e_<role> identities into this app's
// users table (pk = Manus openId) so gateway-issued JWT sessions resolve locally.
import mysql from 'mysql2/promise';

const url = process.env.DATABASE_URL || process.env.DRIZZLE_DATABASE_URL || '';
if (!url) { console.error('DATABASE_URL missing in test setup'); process.exit(2); }
const db = await mysql.createPool(url);
const now = Date.now();
// Seeded without transactions/wallet_init so the server's first-login wallet creation runs.
// The oldest account plus 20 filler accounts give the settle tests some registration history.
const users = [
  ['e2e_early', 'E2E Early', 'e2e-early@example.test', now - 1_000_000],
  ...Array.from({ length: 20 }, (_, i) => [`e2e_fill_${String(i + 1).padStart(2, '0')}`, `Filler ${i + 1}`, `filler${i + 1}@example.test`, now - 500_000 + i]),
  ['e2e_user', 'E2E Player', 'e2e-user@example.test', now],
  ['e2e_admin', 'E2E Admin', 'e2e-admin@example.test', now],
  ['e2e_new', 'E2E Newcomer', 'e2e-new@example.test', now],
  ['e2e_zero', 'E2E Zero', 'e2e-zero@example.test', now + 1],
  ['e2e_zero2', 'E2E Zero Two', 'e2e-zero2@example.test', now + 2],
  ['e2e_ref', 'E2E Referee', 'e2e-ref@example.test', now + 3],
];
for (const [id, name, email, created] of users) {
  await db.execute(
    `INSERT IGNORE INTO users (id, display_name, email, email_verified, balance, created_at_ms, updated_at_ms)
     VALUES (?,?,?,?,0,?,?)`,
    [id, name, email, 1, created, now]
  );
}
await db.execute('INSERT IGNORE INTO roles_admin (user_id, created_at_ms) VALUES (?,?)', ['e2e_admin', now]);
await db.end();
console.log('[e2e-seed] seeded 21 filler accounts + e2e_user/e2e_admin/e2e_new/e2e_zero/e2e_zero2');
