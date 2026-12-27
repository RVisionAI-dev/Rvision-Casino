// Rvision Casino — Manus server: Manus OAuth sessions + MySQL wallet/platform API.
// Replaces Firebase Auth/Firestore from the AI Studio export. See architecture.md.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import mysql from 'mysql2/promise';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';

const PROJECT_ID = process.env.MANUS_PROJECT_ID || '';
const PORTAL = (process.env.MANUS_OAUTH_PORTAL_URL || 'https://manus.im').replace(/\/$/, '');
const OAUTH_API = (process.env.MANUS_OAUTH_API_URL || 'https://api.manus.ai').replace(/\/$/, '');
const JWT_SECRET = process.env.MANUS_JWT_SECRET || '';
const DATABASE_URL = process.env.DATABASE_URL || process.env.DRIZZLE_DATABASE_URL || '';

// First-admin setup: set ADMIN_BOOTSTRAP_OPENIDS to a comma-separated list of Manus
// openIds (from the users table / /api/auth/me after signing in once). Never grant
// a role based on email — email is not a trusted identifier here.
const ADMIN_BOOTSTRAP_OPENIDS = new Set(
  String(process.env.ADMIN_BOOTSTRAP_OPENIDS || '').split(',').map((s) => s.trim()).filter(Boolean)
);
const SESSION_COOKIE = 'webdev_app_session';
const STATE_COOKIE = 'rv_oauth_state';
const BLOCKED_WORDS = ['scam', 'hack', 'password', 'otp', 'pin'];

// ── helpers ──────────────────────────────────────────────────────────────────
function b64url(buf) {
  return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function signJwt(payload) {
  const head = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64url(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', JWT_SECRET).update(`${head}.${body}`).digest();
  return `${head}.${body}.${b64url(sig)}`;
}
function verifyJwt(token) {
  if (!token || !JWT_SECRET) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [head, body, sig] = parts;
  const expected = b64url(crypto.createHmac('sha256', JWT_SECRET).update(`${head}.${body}`).digest());
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!payload.exp || payload.exp * 1000 < Date.now()) return null;
    if (PROJECT_ID && payload.appId !== PROJECT_ID) return null;
    return payload;
  } catch {
    return null;
  }
}
function roundChips(v) {
  return Math.round(Number(v || 0) * 100) / 100;
}
function sanitize(str, max) {
  const cleaned = String(str ?? '').trim().replace(/\s+/g, ' ');
  return (cleaned || '-').slice(0, max);
}
function makeId(prefix) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`.replace(/[^a-zA-Z0-9_\-]/g, '');
}
function makeRefCode() {
  return `REF-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}
function num(v, dflt = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : dflt;
}
function parseCookies(req) {
  const out = {};
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    try { out[k] = decodeURIComponent(v); } catch { out[k] = v; }
  }
  return out;
}
function setCookie(res, name, value, maxAgeSec) {
  const attrs = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    `Max-Age=${maxAgeSec}`,
    'HttpOnly',
    'SameSite=None',
    'Secure',
  ];
  res.append('Set-Cookie', attrs.join('; '));
}
function clearCookie(res, name) {
  res.append('Set-Cookie', `${name}=; Path=/; Max-Age=0; HttpOnly; SameSite=None; Secure`);
}
function sessionTokenFor(openId) {
  const now = Math.floor(Date.now() / 1000);
  return signJwt({ openId, appId: PROJECT_ID, iat: now, exp: now + 60 * 60 * 24 * 30 });
}

// ── database pool ────────────────────────────────────────────────────────────
let pool = null;
async function dbPool() {
  if (pool) return pool;
  if (!DATABASE_URL) throw new Error('DATABASE_URL is not configured');
  pool = mysql.createPool({
    uri: DATABASE_URL,
    waitForConnections: true,
    connectionLimit: 5,
    maxIdle: 4,
    idleTimeout: 240000,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10000,
  });
  return pool;
}
async function q(sql, params = []) {
  const p = await dbPool();
  try {
    const [rows] = await p.execute(sql, params);
    return rows;
  } catch (err) {
    // Retry only idempotent reads after a lost connection. Writes are never
    // blind-retried: the original may have committed before the drop.
    const isRead = /^\s*(SELECT|SHOW|DESCRIBE|EXPLAIN)\b/i.test(sql);
    const lost = err && (err.code === 'PROTOCOL_CONNECTION_LOST' || err.code === 'ECONNRESET');
    if (!isRead || !lost) throw err;
    const [rows] = await p.execute(sql, params);
    return rows;
  }
}
async function withTx(fn) {
  const p = await dbPool();
  const conn = await p.getConnection();
  try {
    await conn.beginTransaction();
    const tx = {
      q: async (sql, params = []) => {
        const [rows] = await conn.execute(sql, params);
        return rows;
      },
      exec: async (sql, params = []) => {
        const [result] = await conn.execute(sql, params);
        return result;
      },
    };
    const result = await fn(tx);
    await conn.commit();
    return result;
  } catch (err) {
    try { await conn.rollback(); } catch { /* ignore */ }
    throw err;
  } finally {
    conn.release();
  }
}

// ── platform settings (short cache so control switches apply within seconds) ──
const SETTINGS_CACHE_MS = 5000;
let settingsCache = { at: 0, value: null };
function invalidateSettings() { settingsCache = { at: 0, value: null }; }
async function getSettings() {
  if (settingsCache.value && Date.now() - settingsCache.at < SETTINGS_CACHE_MS) return settingsCache.value;
  const rows = await q("SELECT * FROM platform_settings WHERE id = 'global' LIMIT 1");
  const r = rows[0] || {};
  const value = {
    selfCreditEnabled: r.self_credit_enabled == null ? false : Boolean(r.self_credit_enabled),
    welcomeChips: Math.max(0, Math.min(1000000, Math.round(num(r.welcome_chips, 0)))),
    signupsOpen: r.signups_open == null ? true : Boolean(r.signups_open),
    promo500Enabled: r.promo500_enabled == null ? false : Boolean(r.promo500_enabled),
    signupBonusEnabled: r.signup_bonus_enabled == null ? true : Boolean(r.signup_bonus_enabled),
    signupBonusChips: Math.max(0, Math.min(100000, Math.round(num(r.signup_bonus_chips, 500)))),
    signupTurnoverX: Math.max(1, Math.min(200, Math.round(num(r.signup_turnover_x, 45)))),
    depositBonusEnabled: r.deposit_bonus_enabled == null ? true : Boolean(r.deposit_bonus_enabled),
    depositBonusThreshold: Math.max(1, Math.min(100000, Math.round(num(r.deposit_bonus_threshold, 500)))),
    depositBonusChips: Math.max(0, Math.min(100000, Math.round(num(r.deposit_bonus_chips, 500)))),
    depositBonusTurnoverX: Math.max(1, Math.min(200, Math.round(num(r.deposit_bonus_turnover_x, 20)))),
    referralEnabled: r.referral_enabled == null ? true : Boolean(r.referral_enabled),
    referralRewardChips: Math.max(0, Math.min(100000, Math.round(num(r.referral_reward_chips, 200)))),
    missionEnabled: r.mission_enabled == null ? true : Boolean(r.mission_enabled),
    missionRewardChips: Math.max(0, Math.min(100000, Math.round(num(r.mission_reward_chips, 100)))),
    checkinRewardChips: Math.max(0, Math.min(100000, Math.round(num(r.checkin_reward_chips, 50)))),
  };
  settingsCache = { at: Date.now(), value };
  return value;
}
async function ensureColumn(table, column, definition) {
  const rows = await q(
    'SELECT COUNT(*) AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?',
    [table, column]
  );
  if (Number(rows[0].c) > 0) return false;
  try {
    await q(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  } catch (err) {
    // A concurrent server start may have added it between the check and the ALTER.
    if (err && (err.code === 'ER_DUP_FIELDNAME' || err.errno === 1060)) return false;
    throw err;
  }
  return true;
}

// ── schema + seeds (idempotent) ──────────────────────────────────────────────
const GAME_SEED = [
  ['super_ace', 1, 1000, 97.0], ['fortune_gems', 5, 1000, 97.0], ['money_coming', 5, 500, 96.5],
  ['boxing_king', 5, 500, 97.0], ['golden_empire', 5, 500, 96.8], ['mahjong_ways', 5, 500, 96.9],
  ['mines', 10, 500, 96.0], ['crash', 10, 1000, 96.0], ['limbo', 10, 1000, 96.0],
  ['color_game', 5, 500, 96.2], ['fishing', 5, 250, 96.5], ['baccarat', 10, 2000, 98.9],
  ['dragon_tiger', 10, 2000, 96.3], ['blackjack', 10, 2000, 99.4], ['roulette', 5, 1000, 97.3],
  ['highlow', 10, 500, 97.5],
];
const PROMO_SEED = [
  ['RVISION500', 500, 'Rvision Welcome Code', 1],
  ['WELCOME250', 250, 'Starter Bonus Chips', 1],
  ['BONUS1000', 1000, 'Special Launch Gift', 1],
];

async function migrate() {
  const ddl = [
    `CREATE TABLE IF NOT EXISTS users (
      id VARCHAR(128) PRIMARY KEY,
      display_name VARCHAR(60) NOT NULL DEFAULT 'Player',
      email VARCHAR(120) NOT NULL DEFAULT '',
      email_verified TINYINT(1) NOT NULL DEFAULT 0,
      balance DECIMAL(14,2) NOT NULL DEFAULT 10000,
      total_wagered DECIMAL(14,2) NOT NULL DEFAULT 0,
      total_won DECIMAL(14,2) NOT NULL DEFAULT 0,
      biggest_win DECIMAL(14,2) NOT NULL DEFAULT 0,
      games_played INT NOT NULL DEFAULT 0,
      games_won INT NOT NULL DEFAULT 0,
      last_faucet_ms BIGINT NOT NULL DEFAULT 0,
      created_at_ms BIGINT NOT NULL DEFAULT 0,
      updated_at_ms BIGINT NOT NULL DEFAULT 0,
      KEY idx_users_email (email)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS bets (
      id VARCHAR(64) PRIMARY KEY,
      owner_id VARCHAR(128) NOT NULL,
      game VARCHAR(32) NOT NULL,
      bet_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
      payout DECIMAL(14,2) NOT NULL DEFAULT 0,
      net_change DECIMAL(14,2) NOT NULL DEFAULT 0,
      outcome VARCHAR(16) NOT NULL DEFAULT 'loss',
      summary VARCHAR(200) NOT NULL DEFAULT '',
      server_seed_hash VARCHAR(80) NOT NULL DEFAULT '',
      server_seed VARCHAR(160) NOT NULL DEFAULT '',
      client_seed VARCHAR(80) NOT NULL DEFAULT '',
      nonce BIGINT NOT NULL DEFAULT 0,
      result_detail VARCHAR(160) NOT NULL DEFAULT '',
      created_at_ms BIGINT NOT NULL DEFAULT 0,
      KEY idx_bets_owner (owner_id, created_at_ms)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS transactions (
      id VARCHAR(64) PRIMARY KEY,
      owner_id VARCHAR(128) NOT NULL,
      type VARCHAR(32) NOT NULL,
      amount DECIMAL(14,2) NOT NULL DEFAULT 0,
      balance_after DECIMAL(14,2) NOT NULL DEFAULT 0,
      note VARCHAR(200) NOT NULL DEFAULT '',
      created_at_ms BIGINT NOT NULL DEFAULT 0,
      KEY idx_txs_owner (owner_id, created_at_ms)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS redemptions (
      owner_id VARCHAR(128) NOT NULL,
      code VARCHAR(32) NOT NULL,
      amount DECIMAL(14,2) NOT NULL DEFAULT 0,
      created_at_ms BIGINT NOT NULL DEFAULT 0,
      PRIMARY KEY (owner_id, code)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS prefs (
      owner_id VARCHAR(128) PRIMARY KEY,
      lang VARCHAR(8) NOT NULL DEFAULT 'en',
      frame_color VARCHAR(16) NOT NULL DEFAULT '#C9A25B',
      turbo_default TINYINT(1) NOT NULL DEFAULT 0,
      browser_alerts TINYINT(1) NOT NULL DEFAULT 0,
      fcm_token VARCHAR(256) NOT NULL DEFAULT '',
      favorites JSON NULL,
      claimed_missions JSON NULL,
      updated_at_ms BIGINT NOT NULL DEFAULT 0
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS leaderboard (
      user_id VARCHAR(128) PRIMARY KEY,
      display_name VARCHAR(60) NOT NULL DEFAULT 'Player',
      balance DECIMAL(14,2) NOT NULL DEFAULT 0,
      biggest_win DECIMAL(14,2) NOT NULL DEFAULT 0,
      games_played INT NOT NULL DEFAULT 0,
      is_public TINYINT(1) NOT NULL DEFAULT 1,
      updated_at_ms BIGINT NOT NULL DEFAULT 0
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS cashier_requests (
      id VARCHAR(64) PRIMARY KEY,
      owner_id VARCHAR(128) NOT NULL,
      display_name VARCHAR(60) NOT NULL DEFAULT 'Player',
      type VARCHAR(16) NOT NULL,
      channel VARCHAR(32) NOT NULL DEFAULT 'virtual_wallet',
      amount DECIMAL(14,2) NOT NULL DEFAULT 0,
      bonus_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
      status VARCHAR(16) NOT NULL DEFAULT 'pending',
      reference_code VARCHAR(32) NOT NULL DEFAULT '',
      note VARCHAR(200) NOT NULL DEFAULT '',
      admin_note VARCHAR(200) NOT NULL DEFAULT '',
      created_at_ms BIGINT NOT NULL DEFAULT 0,
      updated_at_ms BIGINT NOT NULL DEFAULT 0,
      KEY idx_cashier_owner (owner_id, created_at_ms),
      KEY idx_cashier_status (status, created_at_ms)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS promo_codes (
      code VARCHAR(32) PRIMARY KEY,
      amount INT NOT NULL DEFAULT 0,
      label VARCHAR(60) NOT NULL DEFAULT 'Bonus Code',
      active TINYINT(1) NOT NULL DEFAULT 1,
      updated_at_ms BIGINT NOT NULL DEFAULT 0
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS game_configs (
      game_id VARCHAR(32) PRIMARY KEY,
      enabled TINYINT(1) NOT NULL DEFAULT 1,
      min_bet INT NOT NULL DEFAULT 1,
      max_bet INT NOT NULL DEFAULT 1000,
      rtp_display DECIMAL(6,2) NOT NULL DEFAULT 96.5,
      updated_at_ms BIGINT NOT NULL DEFAULT 0
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS platform_settings (
      id VARCHAR(16) PRIMARY KEY,
      promo500_enabled TINYINT(1) NOT NULL DEFAULT 1,
      hourly_faucet_chips INT NOT NULL DEFAULT 2500,
      target_rtp DECIMAL(6,2) NOT NULL DEFAULT 96.5,
      maintenance_banner VARCHAR(220) NOT NULL DEFAULT '',
      updated_at_ms BIGINT NOT NULL DEFAULT 0
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS audit_logs (
      id VARCHAR(64) PRIMARY KEY,
      actor_uid VARCHAR(128) NOT NULL DEFAULT '',
      actor_email VARCHAR(120) NOT NULL DEFAULT '',
      action VARCHAR(64) NOT NULL DEFAULT '',
      target VARCHAR(80) NOT NULL DEFAULT '',
      detail VARCHAR(260) NOT NULL DEFAULT '',
      created_at_ms BIGINT NOT NULL DEFAULT 0,
      KEY idx_audit_created (created_at_ms)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS support_tickets (
      id VARCHAR(64) PRIMARY KEY,
      owner_id VARCHAR(128) NOT NULL DEFAULT '',
      display_name VARCHAR(60) NOT NULL DEFAULT 'Player',
      subject VARCHAR(80) NOT NULL DEFAULT 'Inquiry',
      message VARCHAR(400) NOT NULL DEFAULT '',
      status VARCHAR(16) NOT NULL DEFAULT 'open',
      created_at_ms BIGINT NOT NULL DEFAULT 0,
      updated_at_ms BIGINT NOT NULL DEFAULT 0,
      KEY idx_tickets_owner (owner_id, created_at_ms)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS lounge_chat (
      id VARCHAR(64) PRIMARY KEY,
      owner_id VARCHAR(128) NOT NULL DEFAULT '',
      author VARCHAR(60) NOT NULL DEFAULT 'Player',
      frame_color VARCHAR(16) NOT NULL DEFAULT '#C9A25B',
      text VARCHAR(220) NOT NULL DEFAULT '',
      created_at_ms BIGINT NOT NULL DEFAULT 0,
      KEY idx_chat_created (created_at_ms)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS error_logs (
      id VARCHAR(64) PRIMARY KEY,
      owner_id VARCHAR(128) NOT NULL DEFAULT '',
      source VARCHAR(60) NOT NULL DEFAULT 'app',
      message VARCHAR(300) NOT NULL DEFAULT '',
      path VARCHAR(120) NOT NULL DEFAULT '/',
      created_at_ms BIGINT NOT NULL DEFAULT 0,
      KEY idx_err_created (created_at_ms)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS roles_admin (
      user_id VARCHAR(128) PRIMARY KEY,
      created_at_ms BIGINT NOT NULL DEFAULT 0
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  ];
  for (const stmt of ddl) await q(stmt);

  // Additive migrations (monitoring, suspension, wallet init, credit controls)
  await ensureColumn('users', 'last_seen_ms', 'BIGINT NOT NULL DEFAULT 0');
  await ensureColumn('users', 'last_login_ms', 'BIGINT NOT NULL DEFAULT 0');
  await ensureColumn('users', 'status', "VARCHAR(16) NOT NULL DEFAULT 'active'");
  await ensureColumn('users', 'wallet_init', 'TINYINT(1) NOT NULL DEFAULT 0');
  await ensureColumn('platform_settings', 'self_credit_enabled', 'TINYINT(1) NOT NULL DEFAULT 0');
  await ensureColumn('platform_settings', 'welcome_chips', 'INT NOT NULL DEFAULT 0');
  await ensureColumn('platform_settings', 'signups_open', 'TINYINT(1) NOT NULL DEFAULT 1');
  await ensureColumn('platform_settings', 'signup_bonus_enabled', 'TINYINT(1) NOT NULL DEFAULT 1');
  await ensureColumn('platform_settings', 'signup_bonus_chips', 'INT NOT NULL DEFAULT 500');
  await ensureColumn('platform_settings', 'signup_turnover_x', 'INT NOT NULL DEFAULT 45');
  await ensureColumn('users', 'bonus_balance', 'DECIMAL(14,2) NOT NULL DEFAULT 0');
  await ensureColumn('users', 'turnover_required', 'DECIMAL(14,2) NOT NULL DEFAULT 0');
  await ensureColumn('users', 'turnover_done', 'DECIMAL(14,2) NOT NULL DEFAULT 0');
  await ensureColumn('platform_settings', 'deposit_bonus_enabled', 'TINYINT(1) NOT NULL DEFAULT 1');
  await ensureColumn('platform_settings', 'deposit_bonus_threshold', 'INT NOT NULL DEFAULT 500');
  await ensureColumn('platform_settings', 'deposit_bonus_chips', 'INT NOT NULL DEFAULT 500');
  await ensureColumn('platform_settings', 'deposit_bonus_turnover_x', 'INT NOT NULL DEFAULT 20');
  await ensureColumn('platform_settings', 'referral_enabled', 'TINYINT(1) NOT NULL DEFAULT 1');
  await ensureColumn('platform_settings', 'referral_reward_chips', 'INT NOT NULL DEFAULT 200');
  await ensureColumn('platform_settings', 'mission_enabled', 'TINYINT(1) NOT NULL DEFAULT 1');
  await ensureColumn('platform_settings', 'mission_reward_chips', 'INT NOT NULL DEFAULT 100');
  await ensureColumn('platform_settings', 'checkin_reward_chips', 'INT NOT NULL DEFAULT 50');
  await ensureColumn('users', 'referral_code', "VARCHAR(16) NOT NULL DEFAULT ''");
  await ensureColumn('users', 'referred_by', "VARCHAR(128) NOT NULL DEFAULT ''");
  await ensureColumn('users', 'referral_paid', 'TINYINT(1) NOT NULL DEFAULT 0');
  await ensureColumn('users', 'checkin_day', "VARCHAR(12) NOT NULL DEFAULT ''");
  await ensureColumn('users', 'streak_days', 'INT NOT NULL DEFAULT 0');
  await ensureColumn('game_configs', 'max_win', 'INT NOT NULL DEFAULT 0');
  await ensureColumn('cashier_requests', 'credited_amount', 'DECIMAL(14,2) NOT NULL DEFAULT 0');
  // Backfill referral codes
  const noCode = await q("SELECT id FROM users WHERE referral_code = '' LIMIT 2000");
  for (const r of noCode) await q('UPDATE users SET referral_code = ? WHERE id = ?', [referralCodeFor(r.id), r.id]);

  const now = Date.now();
  for (const [gid, minBet, maxBet, rtp] of GAME_SEED) {
    await q(
      'INSERT IGNORE INTO game_configs (game_id, enabled, min_bet, max_bet, rtp_display, updated_at_ms) VALUES (?,1,?,?,?,?)',
      [gid, minBet, maxBet, rtp, now]
    );
  }
  for (const [code, amount, label, active] of PROMO_SEED) {
    await q(
      'INSERT IGNORE INTO promo_codes (code, amount, label, active, updated_at_ms) VALUES (?,?,?,?,?)',
      [code, amount, label, active, now]
    );
  }
  await q(
    "INSERT IGNORE INTO platform_settings (id, promo500_enabled, hourly_faucet_chips, target_rtp, maintenance_banner, updated_at_ms) VALUES ('global',1,2500,96.5,'',?)",
    [now]
  );
  // Existing wallets predate wallet_init: mark them initialized so they are never re-credited.
  await q(
    'UPDATE users u SET wallet_init = 1 WHERE wallet_init = 0 AND EXISTS (SELECT 1 FROM transactions t WHERE t.owner_id = u.id)'
  );
  invalidateSettings();
}

// ── growth helpers (VIP, referrals, daily missions) ─────────────────────────
export const VIP_TIERS = [
  { level: 1, name: 'Bronze', min: 0 },
  { level: 2, name: 'Silver', min: 5000 },
  { level: 3, name: 'Gold', min: 25000 },
  { level: 4, name: 'Platinum', min: 100000 },
  { level: 5, name: 'Diamond', min: 500000 },
];
function vipOf(wagered) {
  const w = num(wagered);
  let tier = VIP_TIERS[0];
  for (const t of VIP_TIERS) if (w >= t.min) tier = t;
  const next = VIP_TIERS.find((t) => t.min > w) || null;
  return { level: tier.level, name: tier.name, wagered: roundChips(w), nextAt: next ? next.min : null, nextName: next ? next.name : null };
}
function referralCodeFor(uid) {
  return 'RV' + crypto.createHash('sha256').update(`rvision-referral:${uid}`).digest('hex').slice(0, 6).toUpperCase();
}
const MANILA_OFFSET_MS = 8 * 3600000;
function manilaDayKey(ms = Date.now()) {
  return new Date(ms + MANILA_OFFSET_MS).toISOString().slice(0, 10);
}
function manilaDayStart(ms = Date.now()) {
  return Math.floor((ms + MANILA_OFFSET_MS) / 86400000) * 86400000 - MANILA_OFFSET_MS;
}
const MISSION_DEFS = [
  { id: 'play10', title: 'Play 10 rounds', metric: 'rounds', target: 10 },
  { id: 'wager2k', title: 'Wager 2,000 chips', metric: 'wagered', target: 2000 },
  { id: 'win3', title: 'Win 3 rounds', metric: 'wins', target: 3 },
];

// ── row mappers ──────────────────────────────────────────────────────────────
function profileOf(r) {
  return {
    uid: r.id,
    displayName: r.display_name,
    email: r.email,
    balance: roundChips(r.balance),
    totalWagered: roundChips(r.total_wagered),
    totalWon: roundChips(r.total_won),
    biggestWin: roundChips(r.biggest_win),
    gamesPlayed: Number(r.games_played || 0),
    gamesWon: Number(r.games_won || 0),
    lastFaucetMs: Number(r.last_faucet_ms || 0),
    status: r.status === 'banned' ? 'banned' : 'active',
    lastSeenMs: Number(r.last_seen_ms || 0),
    lastLoginMs: Number(r.last_login_ms || 0),
    createdAtMs: Number(r.created_at_ms || 0),
    bonusBalance: roundChips(r.bonus_balance),
    turnoverRequired: roundChips(r.turnover_required),
    turnoverDone: roundChips(r.turnover_done),
    turnoverRemaining: Math.max(0, roundChips(num(r.turnover_required) - num(r.turnover_done))),
    vip: vipOf(r.total_wagered),
    referralCode: r.referral_code || referralCodeFor(r.id),
    referredBy: r.referred_by || '',
    streakDays: Number(r.streak_days || 0),
  };
}
function betOf(r) {
  return {
    id: r.id, ownerId: r.owner_id, game: r.game,
    betAmount: roundChips(r.bet_amount), payout: roundChips(r.payout),
    netChange: roundChips(r.net_change), outcome: r.outcome,
    summary: r.summary, serverSeedHash: r.server_seed_hash, serverSeed: r.server_seed,
    clientSeed: r.client_seed, nonce: Number(r.nonce || 0),
    resultDetail: r.result_detail, createdAtMs: Number(r.created_at_ms || 0),
  };
}
function txOf(r) {
  return {
    id: r.id, ownerId: r.owner_id, type: r.type,
    amount: roundChips(r.amount), balanceAfter: roundChips(r.balance_after),
    note: r.note, createdAtMs: Number(r.created_at_ms || 0),
  };
}
function reqOf(r) {
  return {
    id: r.id, ownerId: r.owner_id, displayName: r.display_name, type: r.type,
    channel: r.channel, amount: roundChips(r.amount), bonusAmount: roundChips(r.bonus_amount),
    status: r.status, referenceCode: r.reference_code, note: r.note,
    adminNote: r.admin_note, createdAtMs: Number(r.created_at_ms || 0),
    updatedAtMs: Number(r.updated_at_ms || 0),
  };
}
function auditOf(r) {
  return {
    id: r.id, actorUid: r.actor_uid, actorEmail: r.actor_email, action: r.action,
    target: r.target, detail: r.detail, createdAtMs: Number(r.created_at_ms || 0),
  };
}
function ticketOf(r) {
  return {
    id: r.id, displayName: r.display_name, subject: r.subject, message: r.message,
    status: r.status === 'resolved' ? 'resolved' : 'open', createdAtMs: Number(r.created_at_ms || 0),
  };
}
function chatOf(r) {
  return {
    id: r.id, author: r.author, frameColor: r.frame_color, text: r.text,
    createdAtMs: Number(r.created_at_ms || 0),
  };
}
function promoOf(r) {
  return { code: r.code, amount: Number(r.amount || 0), label: r.label, active: Boolean(r.active) };
}

async function upsertLeaderboard(exec, uid, displayName, balance, biggestWin, gamesPlayed) {
  await exec(
    `INSERT INTO leaderboard (user_id, display_name, balance, biggest_win, games_played, is_public, updated_at_ms)
     VALUES (?,?,?,?,?,1,?)
     ON DUPLICATE KEY UPDATE display_name=VALUES(display_name), balance=VALUES(balance),
       biggest_win=VALUES(biggest_win), games_played=VALUES(games_played), updated_at_ms=VALUES(updated_at_ms)`,
    [uid, sanitize(displayName, 60), roundChips(balance), roundChips(biggestWin), Math.floor(num(gamesPlayed)), Date.now()]
  );
}
async function insertAudit(exec, actorUid, actorEmail, action, target, detail) {
  await exec(
    'INSERT INTO audit_logs (id, actor_uid, actor_email, action, target, detail, created_at_ms) VALUES (?,?,?,?,?,?,?)',
    [makeId('log'), actorUid, String(actorEmail || '').slice(0, 120), action, String(target).slice(0, 80), String(detail).slice(0, 260), Date.now()]
  );
}
async function isAdminUser(user) {
  if (!user) return false;
  const rows = await q('SELECT user_id FROM roles_admin WHERE user_id = ? LIMIT 1', [user.uid]);
  if (rows.length > 0) return true;
  // One-time first-admin bootstrap by explicit openId (env-configured, not email).
  if (ADMIN_BOOTSTRAP_OPENIDS.has(user.uid)) {
    await q('INSERT IGNORE INTO roles_admin (user_id, created_at_ms) VALUES (?,?)', [user.uid, Date.now()]);
    return true;
  }
  return false;
}
async function ensureUser(identity) {
  const openId = String(identity.openId || '');
  if (!openId) throw new Error('Missing openId');
  const displayName = sanitize(identity.name || (identity.email ? identity.email.split('@')[0] : 'Player'), 60);
  const email = String(identity.email || '').slice(0, 120);
  const verified = identity.emailVerified === true ? 1 : 0;
  const now = Date.now();
  const existing = await q('SELECT id FROM users WHERE id = ? LIMIT 1', [openId]);
  if (existing.length === 0) {
    const s = await getSettings();
    if (!s.signupsOpen) {
      const err = new Error('Sign-ups are currently closed');
      err.code = 'SIGNUPS_CLOSED';
      throw err;
    }
  }
  await q(
    `INSERT INTO users (id, display_name, email, email_verified, created_at_ms, updated_at_ms)
     VALUES (?,?,?,?,?,?)
     ON DUPLICATE KEY UPDATE display_name=VALUES(display_name), email=VALUES(email),
       email_verified=VALUES(email_verified), updated_at_ms=VALUES(updated_at_ms)`,
    [openId, displayName, email, verified, now, now]
  );
  await q("UPDATE users SET referral_code = ? WHERE id = ? AND referral_code = ''", [referralCodeFor(openId), openId]);
  const rows = await q('SELECT * FROM users WHERE id = ? LIMIT 1', [openId]);
  return rows[0];
}
async function ensureWallet(userRow) {
  if (Number(userRow.wallet_init || 0) === 1) return;
  const s = await getSettings();
  const chips = s.welcomeChips;
  const bonus = s.signupBonusEnabled ? s.signupBonusChips : 0;
  const turnoverRequired = roundChips(bonus * s.signupTurnoverX);
  const total = roundChips(chips + bonus);
  const now = Date.now();
  await withTx(async (tx) => {
    // Claim initialization atomically so concurrent first requests never double-credit.
    const claim = await tx.exec('UPDATE users SET wallet_init = 1 WHERE id = ? AND wallet_init = 0', [userRow.id]);
    if (!claim.affectedRows) return;
    await tx.q(
      'UPDATE users SET balance = ?, bonus_balance = ?, turnover_required = ?, turnover_done = 0, last_faucet_ms = ?, updated_at_ms = ? WHERE id = ?',
      [total, bonus, turnoverRequired, now, now, userRow.id]
    );
    await upsertLeaderboard(tx.q, userRow.id, userRow.display_name, total, 0, 0);
    if (chips > 0) {
      await tx.q(
        'INSERT INTO transactions (id, owner_id, type, amount, balance_after, note, created_at_ms) VALUES (?,?,?,?,?,?,?)',
        [makeId('tx'), userRow.id, 'welcome_bonus', chips, total, 'Welcome credit from admin', now]
      );
    }
    if (bonus > 0) {
      await tx.q(
        'INSERT INTO transactions (id, owner_id, type, amount, balance_after, note, created_at_ms) VALUES (?,?,?,?,?,?,?)',
        [makeId('tx'), userRow.id, 'signup_bonus', bonus, total, `Registration bonus ${bonus} · turnover ${s.signupTurnoverX}x (${turnoverRequired}) before withdrawal`, now]
      );
    }
  });
}

// Throttled presence: last_seen every 60s, last_login after a 30 min gap.
const lastTouch = new Map();
function touchActivity(userRow) {
  const now = Date.now();
  const local = lastTouch.get(userRow.id) || 0;
  const needSeen = now - Math.max(local, Number(userRow.last_seen_ms || 0)) > 60000;
  const needLogin = now - Number(userRow.last_login_ms || 0) > 30 * 60000;
  if (!needSeen && !needLogin) return;
  if (lastTouch.size > 10000) lastTouch.clear();
  lastTouch.set(userRow.id, now);
  const sets = [];
  const params = [];
  if (needSeen) { sets.push('last_seen_ms = ?'); params.push(now); }
  if (needLogin) { sets.push('last_login_ms = ?'); params.push(now); }
  q(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`, [...params, userRow.id]).catch((e) =>
    console.error('presence update failed:', String(e.message || e).slice(0, 120))
  );
}

// ── Manus OAuth calls ────────────────────────────────────────────────────────
async function oauthPost(method, body) {
  const res = await fetch(`${OAUTH_API}/webdev.v1.WebDevAuthPublicService/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch { data = { raw: text }; }
  if (!res.ok) throw new Error(`${method} failed (${res.status}): ${text.slice(0, 300)}`);
  return data;
}
async function identityFromCode(code, redirectUri) {
  const exchanged = await oauthPost('ExchangeToken', {
    clientId: PROJECT_ID, grantType: 'authorization_code', code, redirectUri,
  });
  const info = await oauthPost('GetUserInfo', { accessToken: exchanged.accessToken });
  return info;
}
async function identityFromJwt(jwtToken) {
  return oauthPost('GetUserInfoWithJwt', { jwtToken, projectId: PROJECT_ID });
}

// ── auth middleware ──────────────────────────────────────────────────────────
function publicOrigin(req) {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() || req.protocol || 'http';
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  return host ? `${proto}://${host}` : '';
}
async function resolveSession(req) {
  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE] || '';
  const payload = verifyJwt(token);
  if (!payload?.openId) return null;
  let rows = [];
  try { rows = await q('SELECT * FROM users WHERE id = ? LIMIT 1', [payload.openId]); } catch { rows = []; }
  if (rows.length > 0) {
    const r = rows[0];
    touchActivity(r);
    return {
      uid: r.id,
      displayName: r.display_name,
      email: r.email,
      emailVerified: Boolean(r.email_verified),
      banned: r.status === 'banned',
      _row: r,
    };
  }
  // Gateway-issued session (Preview auto-login / non-public publish): sync identity.
  try {
    const info = await identityFromJwt(token);
    if (info?.openId && info.openId === payload.openId) {
      const row = await ensureUser({
        openId: info.openId, name: info.name, email: info.email,
        emailVerified: info.emailVerified === true,
      });
      await ensureWallet(row);
      const fresh = await q('SELECT * FROM users WHERE id = ? LIMIT 1', [row.id]);
      const r = fresh[0] || row;
      touchActivity(r);
      return {
        uid: r.id, displayName: r.display_name, email: r.email,
        emailVerified: Boolean(r.email_verified), banned: r.status === 'banned', _row: r,
      };
    }
  } catch (err) {
    console.error('session sync failed:', String(err.message || err).slice(0, 200));
  }
  return null;
}
async function optionalAuth(req, res, next) {
  try { req.user = await resolveSession(req); } catch (err) { console.error('optionalAuth:', err); req.user = null; }
  next();
}
async function requireAuth(req, res, next) {
  try {
    req.user = await resolveSession(req);
    if (!req.user) return res.status(401).json({ error: 'Sign in required.' });
    if (req.user.banned) return res.status(403).json({ error: 'Your account is suspended. Contact the administrator.' });
    next();
  } catch (err) {
    console.error('requireAuth:', err);
    return res.status(500).json({ error: 'Authentication failed.' });
  }
}
async function requireAdmin(req, res, next) {
  try {
    req.user = await resolveSession(req);
    if (!req.user) return res.status(401).json({ error: 'Sign in required.' });
    if (req.user.banned) return res.status(403).json({ error: 'Your account is suspended.' });
    if (!(await isAdminUser(req.user))) return res.status(403).json({ error: 'Admin access required.' });
    next();
  } catch (err) {
    console.error('requireAdmin:', err);
    return res.status(500).json({ error: 'Authorization failed.' });
  }
}
function publicUser(user) {
  if (!user) return null;
  return { uid: user.uid, displayName: user.displayName, email: user.email, emailVerified: Boolean(user.emailVerified) };
}

// ── app ──────────────────────────────────────────────────────────────────────
const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'rvision-casino' }));
app.get('/_app/health', (_req, res) => res.json({ ok: true, service: 'rvision-casino' }));

// Auth routes
app.get('/api/auth/login', (req, res) => {
  const origin = publicOrigin(req);
  if (!origin || !PROJECT_ID) return res.status(500).send('OAuth is not configured.');
  const nonce = crypto.randomBytes(16).toString('hex');
  setCookie(res, STATE_COOKIE, nonce, 600);
  const redirectUri = `${origin}/api/auth/callback`;
  const state = Buffer.from(JSON.stringify({ redirectUri, nonce })).toString('base64url');
  const url = `${PORTAL}/app-auth?appId=${encodeURIComponent(PROJECT_ID)}&redirectUri=${encodeURIComponent(redirectUri)}&state=${encodeURIComponent(state)}&responseType=code`;
  return res.redirect(url);
});

app.get('/api/auth/callback', async (req, res) => {
  const code = String(req.query.code || '');
  const stateParam = String(req.query.state || '');
  const errParam = String(req.query.error || '');
  if (errParam) return res.redirect(`/?auth_error=${encodeURIComponent(errParam === 'access_denied' ? 'Sign-in was cancelled.' : 'Sign-in failed. Please try again.')}`);
  if (!code) return res.redirect('/?auth_error=Sign-in%20failed.%20Please%20try%20again.');
  let expectedRedirect = '';
  try {
    const state = JSON.parse(Buffer.from(stateParam, 'base64url').toString('utf8'));
    const cookies = parseCookies(req);
    const cookieNonce = cookies[STATE_COOKIE] || '';
    if (!state.nonce || !cookieNonce || state.nonce !== cookieNonce) throw new Error('state mismatch');
    expectedRedirect = String(state.redirectUri || '');
  } catch {
    return res.redirect('/?auth_error=Sign-in%20session%20expired.%20Please%20sign%20in%20again.');
  }
  clearCookie(res, STATE_COOKIE);
  try {
    const origin = publicOrigin(req);
    const redirectUri = expectedRedirect || `${origin}/api/auth/callback`;
    const info = await identityFromCode(code, redirectUri);
    const row = await ensureUser({
      openId: info.openId, name: info.name, email: info.email,
      emailVerified: info.emailVerified === true,
    });
    await ensureWallet(row);
    setCookie(res, SESSION_COOKIE, sessionTokenFor(row.id), 60 * 60 * 24 * 30);
    return res.redirect('/');
  } catch (err) {
    console.error('oauth callback failed:', String(err.message || err).slice(0, 300));
    if (err && err.code === 'SIGNUPS_CLOSED') {
      return res.redirect('/?auth_error=New%20sign-ups%20are%20currently%20closed.%20Contact%20the%20admin.');
    }
    return res.redirect('/?auth_error=Sign-in%20failed.%20Please%20try%20again.');
  }
});

app.post('/api/auth/logout', (_req, res) => {
  clearCookie(res, SESSION_COOKIE);
  res.json({ ok: true });
});

app.get('/api/auth/me', optionalAuth, async (req, res) => {
  if (!req.user) return res.json({ user: null, profile: null, isAdmin: false, banned: false });
  const rows = await q('SELECT * FROM users WHERE id = ? LIMIT 1', [req.user.uid]);
  const profile = rows.length ? profileOf(rows[0]) : null;
  return res.json({
    user: publicUser(req.user), profile, isAdmin: await isAdminUser(req.user), banned: Boolean(req.user.banned),
  });
});

// Public data
app.get('/api/leaderboard', async (_req, res) => {
  const rows = await q(
    'SELECT l.*, u.total_wagered AS wagered FROM leaderboard l LEFT JOIN users u ON u.id = l.user_id WHERE l.is_public = 1 ORDER BY l.balance DESC LIMIT 25'
  );
  res.json(rows.map((r) => ({
    userId: r.user_id, displayName: r.display_name, balance: roundChips(r.balance),
    biggestWin: roundChips(r.biggest_win), gamesPlayed: Number(r.games_played || 0),
    isPublic: true, updatedAt: Number(r.updated_at_ms || 0), vip: vipOf(r.wagered),
  })));
});

app.get('/api/config/game-configs', async (_req, res) => {
  const rows = await q('SELECT * FROM game_configs LIMIT 32');
  const out = {};
  for (const r of rows) {
    out[r.game_id] = {
      gameId: r.game_id, enabled: Boolean(r.enabled), minBet: Number(r.min_bet),
      maxBet: Number(r.max_bet), maxWin: Number(r.max_win || 0), rtpDisplay: Number(r.rtp_display), updatedAtMs: Number(r.updated_at_ms || 0),
    };
  }
  res.json(out);
});

app.get('/api/config/platform-settings', async (_req, res) => {
  const rows = await q("SELECT * FROM platform_settings WHERE id = 'global' LIMIT 1");
  if (!rows.length) return res.json({ promo500Enabled: true, hourlyFaucetChips: 2500, targetRtp: 96.5, maintenanceBanner: '', selfCreditEnabled: false, welcomeChips: 0, signupsOpen: true, signupBonusEnabled: true, signupBonusChips: 500, signupTurnoverX: 45 });
  const r = rows[0];
  res.json({
    promo500Enabled: Boolean(r.promo500_enabled), hourlyFaucetChips: Number(r.hourly_faucet_chips),
    targetRtp: Number(r.target_rtp), maintenanceBanner: r.maintenance_banner, updatedAtMs: Number(r.updated_at_ms || 0),
    selfCreditEnabled: Boolean(r.self_credit_enabled), welcomeChips: Number(r.welcome_chips || 0),
    signupsOpen: Boolean(r.signups_open == null ? 1 : r.signups_open),
    signupBonusEnabled: r.signup_bonus_enabled == null ? true : Boolean(r.signup_bonus_enabled),
    signupBonusChips: Number(r.signup_bonus_chips ?? 500), signupTurnoverX: Number(r.signup_turnover_x ?? 45),
    depositBonusEnabled: r.deposit_bonus_enabled == null ? true : Boolean(r.deposit_bonus_enabled),
    depositBonusThreshold: Number(r.deposit_bonus_threshold ?? 500),
    depositBonusChips: Number(r.deposit_bonus_chips ?? 500),
    depositBonusTurnoverX: Number(r.deposit_bonus_turnover_x ?? 20),
    referralEnabled: r.referral_enabled == null ? true : Boolean(r.referral_enabled),
    referralRewardChips: Number(r.referral_reward_chips ?? 200),
    missionEnabled: r.mission_enabled == null ? true : Boolean(r.mission_enabled),
    missionRewardChips: Number(r.mission_reward_chips ?? 100),
    checkinRewardChips: Number(r.checkin_reward_chips ?? 50),
  });
});

app.get('/api/promo-codes', async (_req, res) => {
  const rows = await q('SELECT * FROM promo_codes ORDER BY code ASC LIMIT 50');
  res.json(rows.map(promoOf));
});

app.get('/api/chat', async (_req, res) => {
  const rows = await q('SELECT * FROM lounge_chat ORDER BY created_at_ms DESC LIMIT 30');
  res.json(rows.map(chatOf).reverse());
});

// Signed-in player API
app.get('/api/me/bootstrap', requireAuth, async (req, res) => {
  await ensureWallet(req.user._row);
  const [uRows, bRows, tRows] = await Promise.all([
    q('SELECT * FROM users WHERE id = ? LIMIT 1', [req.user.uid]),
    q('SELECT * FROM bets WHERE owner_id = ? ORDER BY created_at_ms DESC LIMIT 50', [req.user.uid]),
    q('SELECT * FROM transactions WHERE owner_id = ? ORDER BY created_at_ms DESC LIMIT 30', [req.user.uid]),
  ]);
  res.json({
    user: publicUser(req.user),
    profile: uRows.length ? profileOf(uRows[0]) : null,
    bets: bRows.map(betOf),
    transactions: tRows.map(txOf),
    isAdmin: await isAdminUser(req.user),
    status: req.user.banned ? 'banned' : 'active',
  });
});

app.post('/api/me/settle', requireAuth, async (req, res) => {
  const b = req.body || {};
  const betAmount = Math.max(0.01, Math.min(1000000, roundChips(b.betAmount)));
  let payout = Math.max(0, Math.min(100000000, roundChips(b.payout)));
  let outcome = ['win', 'loss', 'push'].includes(b.outcome) ? b.outcome : 'loss';
  const betId = makeId('bet');
  const now = Date.now();
  const GAME_IDS = new Set(['super_ace','fortune_gems','money_coming','boxing_king','golden_empire','mahjong_ways','mines','crash','limbo','color_game','fishing','baccarat','dragon_tiger','blackjack','roulette','highlow']);
  const gameId = String(b.game || '').slice(0, 32);
  if (!GAME_IDS.has(gameId)) return res.status(400).json({ error: 'Unknown game.' });
  // Per-game maximum win (admin engine setting). 0 = unlimited.
  const cfgRow = (await q('SELECT max_win FROM game_configs WHERE game_id = ? LIMIT 1', [gameId]))[0];
  const maxWin = Math.max(0, num(cfgRow?.max_win));
  if (maxWin > 0 && payout > maxWin) payout = roundChips(maxWin);
  const netChange = roundChips(payout - betAmount);
  // The recorded outcome is always derived from the amounts actually settled:
  // payout > stake = win, payout = stake = push, payout < stake (including 0) = loss.
  // No rule may turn a paid round into a loss: players are always paid what the game showed.
  outcome = payout > betAmount ? 'win' : payout === betAmount ? 'push' : 'loss';
  const result = await withTx(async (tx) => {
    const rows = await tx.q('SELECT * FROM users WHERE id = ? LIMIT 1 FOR UPDATE', [req.user.uid]);
    if (!rows.length) throw new Error('User not found');
    const prev = rows[0];
    if (num(prev.balance) < betAmount) return { insufficient: true };
    const nextBalance = Math.min(1000000000, roundChips(num(prev.balance) + netChange));
    const gamesPlayed = Number(prev.games_played || 0) + 1;
    const gamesWon = Number(prev.games_won || 0) + (outcome === 'win' ? 1 : 0);
    const biggestWin = Math.max(num(prev.biggest_win), payout);
    // Bonus turnover: every wagered chip counts until the requirement is met.
    const required = num(prev.turnover_required);
    const turnoverDone = roundChips(Math.min(required, num(prev.turnover_done) + betAmount));
    await tx.q(
      `UPDATE users SET balance=?, total_wagered=?, total_won=?, biggest_win=?, games_played=?, games_won=?, turnover_done=?, updated_at_ms=? WHERE id=?`,
      [nextBalance, roundChips(num(prev.total_wagered) + betAmount), roundChips(num(prev.total_won) + payout), roundChips(biggestWin), gamesPlayed, gamesWon, turnoverDone, now, req.user.uid]
    );
    await upsertLeaderboard(tx.q, req.user.uid, prev.display_name, nextBalance, biggestWin, gamesPlayed);
    await tx.q(
      `INSERT INTO bets (id, owner_id, game, bet_amount, payout, net_change, outcome, summary, server_seed_hash, server_seed, client_seed, nonce, result_detail, created_at_ms)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [betId, req.user.uid, gameId, betAmount, payout, netChange, outcome,
       sanitize(b.summary, 160), String(b.serverSeedHash || '').toLowerCase().slice(0, 64),
       String(b.serverSeed || '').slice(0, 128), sanitize(b.clientSeed, 64),
       Math.max(0, Math.floor(num(b.nonce))), sanitize(b.resultDetail, 120), now]
    );
    // Referral reward: paid to the inviter once the invited player completes turnover.
    let referral = null;
    const s = await getSettings();
    if (required > 0 && turnoverDone + 0.01 >= required && prev.referred_by && !Number(prev.referral_paid || 0) && s.referralEnabled && s.referralRewardChips > 0) {
      const inviters = await tx.q('SELECT id, display_name, balance FROM users WHERE id = ? LIMIT 1 FOR UPDATE', [prev.referred_by]);
      if (inviters.length && inviters[0].id !== req.user.uid) {
        const inv = inviters[0];
        const invBal = Math.min(1000000000, roundChips(num(inv.balance) + s.referralRewardChips));
        await tx.q('UPDATE users SET balance=?, updated_at_ms=? WHERE id=?', [invBal, now, inv.id]);
        await tx.q('UPDATE leaderboard SET balance=?, updated_at_ms=? WHERE user_id=?', [invBal, now, inv.id]);
        await tx.q('INSERT INTO transactions (id, owner_id, type, amount, balance_after, note, created_at_ms) VALUES (?,?,?,?,?,?,?)',
          [makeId('tx'), inv.id, 'referral_reward', s.referralRewardChips, invBal,
           sanitize(`Referral reward: ${prev.display_name} completed ${roundChips(required)} turnover`, 120), now]);
        await tx.q('UPDATE users SET referral_paid = 1 WHERE id = ?', [req.user.uid]);
        referral = { reward: s.referralRewardChips, inviterId: inv.id };
      } else if (inviters.length === 0) {
        await tx.q('UPDATE users SET referral_paid = 1 WHERE id = ?', [req.user.uid]);
      }
    }
    return { balance: nextBalance, gamesPlayed, gamesWon, biggestWin, turnoverDone, turnoverRequired: required, payout, netChange, referral };
  });
  if (result.insufficient) return res.status(409).json({ error: 'Insufficient balance for this bet.' });
  res.json({ ok: true, betId, ...result });
});

app.post('/api/me/claim-chips', requireAuth, async (req, res) => {
  const s = await getSettings();
  if (!s.selfCreditEnabled) {
    return res.status(403).json({ error: 'Complimentary chips are disabled. Chips are added by the admin only.' });
  }
  const kind = String(req.body?.kind || 'daily_faucet');
  const allowed = { daily_faucet: 2500, reload_bonus: 5000, promo_match_bonus: 1000 };
  if (!(kind in allowed)) return res.status(400).json({ error: 'Invalid claim kind.' });
  const amount = allowed[kind];
  const note = kind === 'promo_match_bonus'
    ? 'Cash In 500, Get 500 match bonus (virtual chips)'
    : kind === 'reload_bonus' ? 'Low-balance reload (virtual chips)' : 'Hourly complimentary chips';
  const now = Date.now();
  const result = await withTx(async (tx) => {
    if (kind === 'promo_match_bonus') {
      const seen = await tx.q("SELECT id FROM transactions WHERE owner_id=? AND type='promo_match_bonus' LIMIT 1", [req.user.uid]);
      if (seen.length) return { alreadyClaimed: true };
    }
    const rows = await tx.q('SELECT * FROM users WHERE id = ? LIMIT 1 FOR UPDATE', [req.user.uid]);
    if (!rows.length) throw new Error('User not found');
    const prev = rows[0];
    const lastFaucet = Number(prev.last_faucet_ms || 0);
    const HOURLY_MS = 60 * 60 * 1000;
    if (kind === 'daily_faucet' && lastFaucet && Date.now() - lastFaucet < HOURLY_MS && num(prev.balance) >= 50) {
      return { cooldown: true, retryAfterMs: HOURLY_MS - (Date.now() - lastFaucet) };
    }
    if (kind === 'reload_bonus' && num(prev.balance) >= 50) return { notEligible: true };
    const balanceAfter = Math.min(1000000000, roundChips(num(prev.balance) + amount));
    const lastFaucetMs = kind === 'promo_match_bonus' ? Number(prev.last_faucet_ms || 0) : now;
    await tx.q('UPDATE users SET balance=?, last_faucet_ms=?, updated_at_ms=? WHERE id=?', [balanceAfter, lastFaucetMs, now, req.user.uid]);
    await upsertLeaderboard(tx.q, req.user.uid, prev.display_name, balanceAfter, prev.biggest_win, prev.games_played);
    const txId = makeId('tx');
    await tx.q(
      'INSERT INTO transactions (id, owner_id, type, amount, balance_after, note, created_at_ms) VALUES (?,?,?,?,?,?,?)',
      [txId, req.user.uid, kind, amount, balanceAfter, note, now]
    );
    return { txId, amount, balanceAfter, lastFaucetMs };
  });
  if (result.alreadyClaimed) return res.status(409).json({ error: 'Promo bonus already claimed.' });
  if (result.cooldown) return res.status(429).json({ error: 'Hourly chips are not ready yet.', retryAfterMs: result.cooldownRetryAfterMs || result.retryAfterMs || 0 });
  if (result.notEligible) return res.status(409).json({ error: 'Reload bonus is only available at a low balance.' });
  res.json({ ok: true, ...result });
});



app.get('/api/me/cashier-requests', requireAuth, async (req, res) => {
  const rows = await q('SELECT * FROM cashier_requests WHERE owner_id = ? ORDER BY created_at_ms DESC LIMIT 40', [req.user.uid]);
  res.json(rows.map(reqOf));
});

app.post('/api/me/cashier-requests', requireAuth, async (req, res) => {
  const b = req.body || {};
  const type = b.type === 'withdrawal' ? 'withdrawal' : 'deposit';
  const amount = Math.max(1, Math.min(100000, roundChips(b.amount)));
  const s = await getSettings();
  if (type === 'withdrawal') {
    const rows = await q('SELECT balance, turnover_required, turnover_done FROM users WHERE id = ? LIMIT 1', [req.user.uid]);
    const u = rows[0];
    if (!u) return res.status(404).json({ error: 'User not found.' });
    const req2 = num(u.turnover_required);
    const done = num(u.turnover_done);
    if (done + 0.01 < req2) {
      return res.status(400).json({
        error: `Turnover requirement not met: ${roundChips(done)} / ${roundChips(req2)} wagered. Withdrawals unlock once turnover is complete.`,
        turnoverDone: roundChips(done), turnoverRequired: roundChips(req2),
      });
    }
    if (amount > num(u.balance)) return res.status(400).json({ error: 'Withdrawal exceeds your balance.' });
  }
  // Bonuses are only allowed when self-credit is enabled and the 500+500 promo is live.
  const bonusAmount =
    s.selfCreditEnabled && s.promo500Enabled && type === 'deposit' && amount >= 500
      ? 500
      : 0;
  const id = makeId('req');
  const now = Date.now();
  await q(
    `INSERT INTO cashier_requests (id, owner_id, display_name, type, channel, amount, bonus_amount, status, reference_code, note, admin_note, created_at_ms, updated_at_ms)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [id, req.user.uid, sanitize(req.user.displayName, 60), type, sanitize(b.channel || 'virtual_wallet', 32),
     amount, bonusAmount, 'pending', makeRefCode(), sanitize(b.note || 'Simulated virtual chip request', 160), '', now, now]
  );
  const rows = await q('SELECT * FROM cashier_requests WHERE id = ? LIMIT 1', [id]);
  res.json(rows.length ? reqOf(rows[0]) : { id });
});

app.get('/api/me/support-tickets', requireAuth, async (req, res) => {
  const rows = await q('SELECT * FROM support_tickets WHERE owner_id = ? ORDER BY created_at_ms DESC LIMIT 30', [req.user.uid]);
  res.json(rows.map(ticketOf));
});

app.post('/api/me/support-tickets', requireAuth, async (req, res) => {
  const b = req.body || {};
  const id = makeId('tkt');
  const now = Date.now();
  await q(
    'INSERT INTO support_tickets (id, owner_id, display_name, subject, message, status, created_at_ms, updated_at_ms) VALUES (?,?,?,?,?,?,?,?)',
    [id, req.user.uid, sanitize(b.displayName || req.user.displayName || 'Guest', 60),
     sanitize(b.subject || 'General Inquiry', 60), sanitize(b.message, 300), 'open', now, now]
  );
  res.json({ id, displayName: sanitize(b.displayName || req.user.displayName || 'Guest', 60), subject: sanitize(b.subject || 'General Inquiry', 60), message: sanitize(b.message, 300), status: 'open', createdAtMs: now });
});

app.get('/api/me/promo-redemptions', requireAuth, async (req, res) => {
  const rows = await q('SELECT code FROM redemptions WHERE owner_id = ? LIMIT 100', [req.user.uid]);
  res.json(rows.map((r) => r.code));
});

app.post('/api/me/promo-redeem', requireAuth, async (req, res) => {
  const code = String(req.body?.code || '').trim().toUpperCase().replace(/[^A-Z0-9_\-]/g, '').slice(0, 24);
  if (code.length < 3) return res.status(400).json({ ok: false, error: 'Please enter a valid promo code.' });
  const s = await getSettings();
  if (!s.selfCreditEnabled) {
    return res.json({ ok: false, amount: 0, label: '', error: 'Promo redemption is disabled. Chips are added by the admin only.' });
  }
  const now = Date.now();
  try {
    const result = await withTx(async (tx) => {
      const codes = await tx.q('SELECT * FROM promo_codes WHERE code = ? LIMIT 1', [code]);
      if (!codes.length) return { error: 'Promo code not found or not yet published.' };
      if (!codes[0].active) return { error: 'This promo code is currently paused.' };
      const seen = await tx.q('SELECT code FROM redemptions WHERE owner_id = ? AND code = ? LIMIT 1', [req.user.uid, code]);
      if (seen.length) return { error: 'You already redeemed this code.' };
      const amount = roundChips(Math.max(1, Math.min(10000, num(codes[0].amount))));
      const label = sanitize(codes[0].label || code, 60);
      const users = await tx.q('SELECT * FROM users WHERE id = ? LIMIT 1', [req.user.uid]);
      if (!users.length) return { error: 'User not found.' };
      const prev = users[0];
      const nextBalance = roundChips(Math.min(1000000000, num(prev.balance) + amount));
      await tx.q('INSERT INTO redemptions (owner_id, code, amount, created_at_ms) VALUES (?,?,?,?)', [req.user.uid, code, amount, now]);
      await tx.q('UPDATE users SET balance=?, updated_at_ms=? WHERE id=?', [nextBalance, now, req.user.uid]);
      await upsertLeaderboard(tx.q, req.user.uid, prev.display_name, nextBalance, prev.biggest_win, prev.games_played);
      await tx.q(
        'INSERT INTO transactions (id, owner_id, type, amount, balance_after, note, created_at_ms) VALUES (?,?,?,?,?,?,?)',
        [makeId('tx'), req.user.uid, 'daily_faucet', amount, nextBalance, sanitize(`Promo Code ${code} (${label})`, 120), now]
      );
      return { ok: true, amount, label, newBalance: nextBalance };
    });
    if (result.error) return res.json({ ok: false, amount: 0, label: '', error: result.error });
    return res.json(result);
  } catch (err) {
    console.error('promo-redeem:', err);
    return res.status(500).json({ ok: false, amount: 0, label: '', error: 'Unable to verify promo code. Please try again.' });
  }
});

app.get('/api/me/prefs', requireAuth, async (req, res) => {
  const rows = await q('SELECT * FROM prefs WHERE owner_id = ? LIMIT 1', [req.user.uid]);
  if (!rows.length) return res.json(null);
  const r = rows[0];
  const parseJson = (v, dflt) => { try { return v == null ? dflt : (typeof v === 'string' ? JSON.parse(v) : v); } catch { return dflt; } };
  res.json({
    lang: r.lang === 'tl' ? 'tl' : 'en',
    frameColor: /^#[0-9a-fA-F]{3,8}$/.test(r.frame_color) ? r.frame_color : '#C9A25B',
    turboDefault: Boolean(r.turbo_default),
    browserAlerts: Boolean(r.browser_alerts),
    fcmToken: String(r.fcm_token || '').slice(0, 256),
    favorites: parseJson(r.favorites, []),
    claimedMissions: parseJson(r.claimed_missions, []),
  });
});

app.put('/api/me/prefs', requireAuth, async (req, res) => {
  const b = req.body || {};
  const favorites = Array.isArray(b.favorites) ? b.favorites.filter((x) => typeof x === 'string').slice(0, 100).map((f) => f.slice(0, 80)) : [];
  const claimedMissions = Array.isArray(b.claimedMissions) ? b.claimedMissions.filter((x) => typeof x === 'string').slice(0, 32).map((m) => m.slice(0, 48)) : [];
  await q(
    `INSERT INTO prefs (owner_id, lang, frame_color, turbo_default, browser_alerts, fcm_token, favorites, claimed_missions, updated_at_ms)
     VALUES (?,?,?,?,?,?,?,?,?)
     ON DUPLICATE KEY UPDATE lang=VALUES(lang), frame_color=VALUES(frame_color), turbo_default=VALUES(turbo_default),
       browser_alerts=VALUES(browser_alerts), fcm_token=VALUES(fcm_token), favorites=VALUES(favorites),
       claimed_missions=VALUES(claimed_missions), updated_at_ms=VALUES(updated_at_ms)`,
    [req.user.uid, b.lang === 'tl' ? 'tl' : 'en',
     /^#[0-9a-fA-F]{3,8}$/.test(b.frameColor || '') ? b.frameColor : '#C9A25B',
     b.turboDefault ? 1 : 0, b.browserAlerts ? 1 : 0,
     String(b.fcmToken || '').slice(0, 256), JSON.stringify(favorites), JSON.stringify(claimedMissions), Date.now()]
  );
  res.json({ ok: true });
});

app.post('/api/me/chat', requireAuth, async (req, res) => {
  const clean = String(req.body?.text || '').trim().slice(0, 180);
  if (!clean) return res.status(400).json({ ok: false, error: 'Message is empty.' });
  if (BLOCKED_WORDS.some((w) => clean.toLowerCase().includes(w))) {
    return res.status(400).json({ ok: false, error: 'Message blocked by chat safety filter.' });
  }
  const id = makeId('msg');
  const now = Date.now();
  const frameColor = /^#[0-9a-fA-F]{3,8}$/.test(req.body?.frameColor || '') ? req.body.frameColor : '#C9A25B';
  const author = sanitize(req.body?.author || req.user.displayName || 'Player', 40);
  await q(
    'INSERT INTO lounge_chat (id, owner_id, author, frame_color, text, created_at_ms) VALUES (?,?,?,?,?,?)',
    [id, req.user.uid, author, frameColor, clean, now]
  );
  res.json({ ok: true, id, createdAtMs: now });
});

app.post('/api/me/error-logs', requireAuth, async (req, res) => {
  const b = req.body || {};
  const id = makeId('err');
  await q(
    'INSERT INTO error_logs (id, owner_id, source, message, path, created_at_ms) VALUES (?,?,?,?,?,?)',
    [id, req.user.uid, sanitize(b.source || 'app', 40), sanitize(b.message || 'Unknown error', 240), sanitize(b.path || '/', 100), Date.now()]
  );
  res.json({ ok: true, id });
});

// Admin API
app.get('/api/admin/data', requireAdmin, async (_req, res) => {
  const [uRows, rRows, aRows] = await Promise.all([
    q('SELECT * FROM users ORDER BY balance DESC LIMIT 100'),
    q('SELECT * FROM cashier_requests ORDER BY created_at_ms DESC LIMIT 100'),
    q('SELECT * FROM audit_logs ORDER BY created_at_ms DESC LIMIT 80'),
  ]);
  res.json({ users: uRows.map(profileOf), requests: rRows.map(reqOf), auditLogs: aRows.map(auditOf) });
});

app.post('/api/admin/cashier-review', requireAdmin, async (req, res) => {
  const b = req.body || {};
  const decision = b.decision === 'approved' ? 'approved' : 'rejected';
  const safeAdminNote = sanitize(b.adminNote || (decision === 'approved' ? 'Approved (virtual chips)' : 'Declined by admin'), 160);
  const now = Date.now();
  const result = await withTx(async (tx) => {
    const rows = await tx.q('SELECT * FROM cashier_requests WHERE id = ? LIMIT 1', [String(b.id || '')]);
    if (!rows.length) return { error: 'Request not found.' };
    const reqRow = rows[0];
    if (reqRow.status !== 'pending') return { error: 'This request was already reviewed.' };
    await tx.q('UPDATE cashier_requests SET status=?, admin_note=?, updated_at_ms=? WHERE id=?', [decision, safeAdminNote, now, reqRow.id]);
    let credited = 0;
    let bonusGiven = 0;
    if (decision === 'approved') {
      const users = await tx.q('SELECT * FROM users WHERE id = ? LIMIT 1 FOR UPDATE', [reqRow.owner_id]);
      if (users.length) {
        const u = users[0];
        const s = await getSettings();
        // Admin can override the credit amount at approval time (e.g. money received differs from request).
        const creditAmount = b.creditAmount === undefined ? num(reqRow.amount) : Math.max(0, Math.min(100000000, roundChips(num(b.creditAmount))));
        let bonus = 0;
        if (reqRow.type === 'deposit') {
          if (b.bonusAmount !== undefined) bonus = Math.max(0, Math.min(100000, roundChips(num(b.bonusAmount))));
          else if (s.depositBonusEnabled && creditAmount >= s.depositBonusThreshold) bonus = s.depositBonusChips;
        }
        const delta = reqRow.type === 'deposit' ? creditAmount + bonus : -num(reqRow.amount);
        const nextBal = Math.max(0, Math.min(1000000000, roundChips(num(u.balance) + delta)));
        const nextTurnover = reqRow.type === 'deposit' && bonus > 0
          ? roundChips(num(u.turnover_required) + bonus * s.depositBonusTurnoverX)
          : num(u.turnover_required);
        await tx.q('UPDATE users SET balance=?, turnover_required=?, bonus_balance=?, updated_at_ms=? WHERE id=?',
          [nextBal, nextTurnover, roundChips(num(u.bonus_balance) + bonus), now, reqRow.owner_id]);
        await tx.q('UPDATE leaderboard SET balance=?, updated_at_ms=? WHERE user_id=?', [nextBal, now, reqRow.owner_id]);
        await tx.q('UPDATE cashier_requests SET credited_amount=?, bonus_amount=? WHERE id=?',
          [reqRow.type === 'deposit' ? creditAmount : num(reqRow.amount), bonus, reqRow.id]);
        if (reqRow.type === 'deposit') {
          credited = creditAmount;
          bonusGiven = bonus;
          if (creditAmount > 0) {
            await tx.q('INSERT INTO transactions (id, owner_id, type, amount, balance_after, note, created_at_ms) VALUES (?,?,?,?,?,?,?)',
              [makeId('tx'), reqRow.owner_id, 'deposit', creditAmount, nextBal, sanitize(`Deposit approved (${reqRow.reference_code})`, 120), now]);
          }
          if (bonus > 0) {
            await tx.q('INSERT INTO transactions (id, owner_id, type, amount, balance_after, note, created_at_ms) VALUES (?,?,?,?,?,?,?)',
              [makeId('tx'), reqRow.owner_id, 'deposit_bonus', bonus, nextBal,
               sanitize(`Deposit bonus ${bonus} · turnover ${s.depositBonusTurnoverX}x before withdrawal`, 120), now]);
          }
        }
      }
    }
    await insertAudit(tx.q, req.user.uid, req.user.email, `cashier_${decision}`, reqRow.reference_code,
      `${reqRow.display_name} · ${reqRow.type} credited=${credited || num(reqRow.amount)}${bonusGiven ? ` +bonus ${bonusGiven}` : ''} · ${safeAdminNote}`.slice(0, 220));
    return { ok: true, credited, bonus: bonusGiven };
  });
  if (result.error) return res.status(404).json({ error: result.error });
  res.json(result);
});

app.post('/api/admin/adjust-balance', requireAdmin, async (req, res) => {
  const targetUid = String(req.body?.targetUid || '').slice(0, 128);
  const delta = roundChips(req.body?.delta);
  const reason = sanitize(req.body?.reason || 'Manual admin adjustment', 180);
  const now = Date.now();
  const result = await withTx(async (tx) => {
    const rows = await tx.q('SELECT * FROM users WHERE id = ? LIMIT 1', [targetUid]);
    if (!rows.length) return { error: 'User not found.' };
    const curBal = num(rows[0].balance);
    const nextBal = Math.max(0, Math.min(1000000000, roundChips(curBal + delta)));
    await tx.q('UPDATE users SET balance=?, updated_at_ms=? WHERE id=?', [nextBal, now, targetUid]);
    await tx.q('UPDATE leaderboard SET balance=?, updated_at_ms=? WHERE user_id=?', [nextBal, now, targetUid]);
    if (delta !== 0) {
      await tx.q(
        'INSERT INTO transactions (id, owner_id, type, amount, balance_after, note, created_at_ms) VALUES (?,?,?,?,?,?,?)',
        [makeId('tx'), targetUid, delta > 0 ? 'admin_credit' : 'admin_debit', Math.abs(delta), nextBal,
         sanitize(`${delta > 0 ? 'Admin credit' : 'Admin debit'}: ${reason}`, 120), now]
      );
    }
    await insertAudit(tx.q, req.user.uid, req.user.email, 'balance_adjust', targetUid.slice(0, 40),
      `${delta >= 0 ? '+' : ''}${delta} chips (${curBal} → ${nextBal}) · ${reason}`.slice(0, 220));
    return { ok: true, balance: nextBal };
  });
  if (result.error) return res.status(404).json({ error: result.error });
  res.json(result);
});

app.put('/api/admin/game-config', requireAdmin, async (req, res) => {
  const b = req.body || {};
  const gameId = String(b.gameId || '').slice(0, 32);
  if (!gameId) return res.status(400).json({ error: 'gameId required.' });
  const minBet = Math.max(1, Math.min(100000, Math.round(num(b.minBet, 1))));
  const maxBet = Math.max(minBet, Math.min(1000000, Math.round(num(b.maxBet, 1000))));
  const rtpDisplay = Math.max(80, Math.min(99.9, Number(num(b.rtpDisplay, 96.5).toFixed(2))));
  const enabled = b.enabled === false ? 0 : 1;
  const curCfg = (await q('SELECT max_win FROM game_configs WHERE game_id = ? LIMIT 1', [gameId]))[0];
  const maxWin = Math.max(0, Math.min(100000000, Math.round(num(b.maxWin ?? curCfg?.max_win ?? 0))));
  const now = Date.now();
  await withTx(async (tx) => {
    await tx.q(
      `INSERT INTO game_configs (game_id, enabled, min_bet, max_bet, rtp_display, max_win, updated_at_ms) VALUES (?,?,?,?,?,?,?)
       ON DUPLICATE KEY UPDATE enabled=VALUES(enabled), min_bet=VALUES(min_bet), max_bet=VALUES(max_bet),
         rtp_display=VALUES(rtp_display), max_win=VALUES(max_win), updated_at_ms=VALUES(updated_at_ms)`,
      [gameId, enabled, minBet, maxBet, rtpDisplay, maxWin, now]
    );
    await insertAudit(tx.q, req.user.uid, req.user.email, 'engine_config', gameId,
      `enabled=${Boolean(enabled)} · limits ${minBet}-${maxBet} · maxWin=${maxWin || 'none'} · RTP ${rtpDisplay}%`);
  });
  res.json({ ok: true });
});

app.put('/api/admin/platform-settings', requireAdmin, async (req, res) => {
  const b = req.body || {};
  const hourly = Math.max(100, Math.min(50000, Math.round(num(b.hourlyFaucetChips, 2500))));
  const targetRtp = Math.max(80, Math.min(99, Number(num(b.targetRtp, 96.5).toFixed(1))));
  const banner = String(b.maintenanceBanner || '').slice(0, 200);
  const promo = b.promo500Enabled === false ? 0 : 1;
  const welcomeChips = Math.max(0, Math.min(1000000, Math.round(num(b.welcomeChips, 0))));
  const now = Date.now();
  const current = await q("SELECT * FROM platform_settings WHERE id = 'global' LIMIT 1");
  const cur = current[0] || {};
  const selfCredit = b.selfCreditEnabled === undefined ? (cur.self_credit_enabled ? 1 : 0) : b.selfCreditEnabled ? 1 : 0;
  const signupsOpen = b.signupsOpen === undefined ? (cur.signups_open == null ? 1 : Number(cur.signups_open)) : b.signupsOpen ? 1 : 0;
  const bonusOn = b.signupBonusEnabled === undefined ? (cur.signup_bonus_enabled == null ? 1 : Number(cur.signup_bonus_enabled)) : b.signupBonusEnabled ? 1 : 0;
  const bonusChips = b.signupBonusChips === undefined ? Math.round(num(cur.signup_bonus_chips, 500)) : Math.max(0, Math.min(100000, Math.round(num(b.signupBonusChips))));
  const turnoverX = b.signupTurnoverX === undefined ? Math.round(num(cur.signup_turnover_x, 45)) : Math.max(1, Math.min(200, Math.round(num(b.signupTurnoverX))));
  const pick = (key, col, def, min, max) => (b[key] === undefined ? Math.round(num(cur[col], def)) : Math.max(min, Math.min(max, Math.round(num(b[key])))));
  const pickOn = (key, col, def) => (b[key] === undefined ? (cur[col] == null ? def : Number(cur[col])) : b[key] ? 1 : 0);
  const depBonusOn = pickOn('depositBonusEnabled', 'deposit_bonus_enabled', 1);
  const depBonusThreshold = pick('depositBonusThreshold', 'deposit_bonus_threshold', 500, 1, 100000);
  const depBonusChips = pick('depositBonusChips', 'deposit_bonus_chips', 500, 0, 100000);
  const depBonusX = pick('depositBonusTurnoverX', 'deposit_bonus_turnover_x', 20, 1, 200);
  const refOn = pickOn('referralEnabled', 'referral_enabled', 1);
  const refReward = pick('referralRewardChips', 'referral_reward_chips', 200, 0, 100000);
  const missionOn = pickOn('missionEnabled', 'mission_enabled', 1);
  const missionReward = pick('missionRewardChips', 'mission_reward_chips', 100, 0, 100000);
  const checkinReward = pick('checkinRewardChips', 'checkin_reward_chips', 50, 0, 100000);
  await withTx(async (tx) => {
    await tx.q(
      `UPDATE platform_settings SET promo500_enabled=?, hourly_faucet_chips=?, target_rtp=?, maintenance_banner=?,
         self_credit_enabled=?, welcome_chips=?, signups_open=?, signup_bonus_enabled=?, signup_bonus_chips=?, signup_turnover_x=?,
         deposit_bonus_enabled=?, deposit_bonus_threshold=?, deposit_bonus_chips=?, deposit_bonus_turnover_x=?,
         referral_enabled=?, referral_reward_chips=?, mission_enabled=?, mission_reward_chips=?, checkin_reward_chips=?, updated_at_ms=? WHERE id='global'`,
      [promo, hourly, targetRtp, banner, selfCredit, welcomeChips, signupsOpen, bonusOn, bonusChips, turnoverX,
       depBonusOn, depBonusThreshold, depBonusChips, depBonusX, refOn, refReward, missionOn, missionReward, checkinReward, now]
    );
    await insertAudit(tx.q, req.user.uid, req.user.email, 'platform_settings', 'global',
      `promo500=${Boolean(promo)} · faucet=${hourly} · RTP=${targetRtp}% · selfCredit=${Boolean(selfCredit)} · welcome=${welcomeChips} · signups=${Boolean(signupsOpen)} · signupBonus=${Boolean(bonusOn)} ${bonusChips}x${turnoverX} · depositBonus=${Boolean(depBonusOn)} ${depBonusThreshold}+${depBonusChips}x${depBonusX} · referral=${Boolean(refOn)} ${refReward} · missions=${Boolean(missionOn)} ${missionReward} · checkin=${checkinReward}`.slice(0, 240));
  });
  invalidateSettings();
  res.json({ ok: true });
});

// Monitoring: live platform stats for the admin console
app.get('/api/admin/overview', requireAdmin, async (_req, res) => {
  const now = Date.now();
  const dayAgo = now - 86400000;
  const weekAgo = now - 7 * 86400000;
  const onlineWindow = now - 5 * 60000;
  const [totals, online, banned, s24, s7, betsToday, pend, tix, chat, errs, recent, settings] = await Promise.all([
    q('SELECT COUNT(*) AS c, COALESCE(SUM(balance),0) AS chips, COALESCE(SUM(total_wagered),0) AS wagered FROM users'),
    q('SELECT COUNT(*) AS c FROM users WHERE last_seen_ms >= ?', [onlineWindow]),
    q("SELECT COUNT(*) AS c FROM users WHERE status = 'banned'"),
    q('SELECT COUNT(*) AS c FROM users WHERE created_at_ms >= ?', [dayAgo]),
    q('SELECT COUNT(*) AS c FROM users WHERE created_at_ms >= ?', [weekAgo]),
    q('SELECT COUNT(*) AS c, COALESCE(SUM(bet_amount),0) AS w, COALESCE(SUM(payout),0) AS p FROM bets WHERE created_at_ms >= ?', [dayAgo]),
    q("SELECT type, COUNT(*) AS c, COALESCE(SUM(amount),0) AS a FROM cashier_requests WHERE status='pending' GROUP BY type"),
    q("SELECT COUNT(*) AS c FROM support_tickets WHERE status <> 'resolved'"),
    q('SELECT COUNT(*) AS c FROM lounge_chat WHERE created_at_ms >= ?', [dayAgo]),
    q('SELECT COUNT(*) AS c FROM error_logs WHERE created_at_ms >= ?', [dayAgo]),
    q('SELECT id, display_name, email, balance, status, created_at_ms, last_seen_ms FROM users ORDER BY created_at_ms DESC LIMIT 12'),
    getSettings(),
  ]);
  const pendDep = pend.find((r) => r.type === 'deposit') || {};
  const pendWd = pend.find((r) => r.type === 'withdrawal') || {};
  const wagered = roundChips(num(betsToday[0].w));
  const paid = roundChips(num(betsToday[0].p));
  res.json({
    generatedAtMs: now,
    players: {
      total: Number(totals[0].c),
      online: Number(online[0].c),
      banned: Number(banned[0].c),
      signups24h: Number(s24[0].c),
      signups7d: Number(s7[0].c),
      chipsOutstanding: roundChips(num(totals[0].chips)),
      lifetimeWagered: roundChips(num(totals[0].wagered)),
    },
    bets24h: { count: Number(betsToday[0].c), wagered, paidOut: paid, houseMargin: roundChips(wagered - paid) },
    cashier: {
      pendingDeposits: Number(pendDep.c || 0), pendingDepositsChips: roundChips(num(pendDep.a)),
      pendingWithdrawals: Number(pendWd.c || 0), pendingWithdrawalsChips: roundChips(num(pendWd.a)),
    },
    community: { openTickets: Number(tix[0].c), chat24h: Number(chat[0].c), errors24h: Number(errs[0].c) },
    recentSignups: recent.map((r) => ({
      uid: r.id, displayName: r.display_name, email: r.email, balance: roundChips(r.balance),
      status: r.status === 'banned' ? 'banned' : 'active', createdAtMs: Number(r.created_at_ms || 0),
      lastSeenMs: Number(r.last_seen_ms || 0),
    })),
    settings,
  });
});

// Control: suspend or reinstate a player account
app.post('/api/admin/player-status', requireAdmin, async (req, res) => {
  const uid = String(req.body?.uid || '').slice(0, 128);
  const status = req.body?.status === 'banned' ? 'banned' : 'active';
  if (!uid) return res.status(400).json({ error: 'uid required.' });
  if (uid === req.user.uid) return res.status(400).json({ error: 'You cannot change your own account status.' });
  const adminRow = await q('SELECT user_id FROM roles_admin WHERE user_id = ? LIMIT 1', [uid]);
  if (adminRow.length) return res.status(400).json({ error: 'Admin accounts cannot be suspended.' });
  const result = await q('UPDATE users SET status = ?, updated_at_ms = ? WHERE id = ?', [status, Date.now(), uid]);
  if (!result.affectedRows) return res.status(404).json({ error: 'User not found.' });
  await insertAudit(q, req.user.uid, req.user.email, `player_${status}`, uid.slice(0, 40),
    sanitize(req.body?.reason || (status === 'banned' ? 'Account suspended by admin' : 'Account reinstated by admin'), 160));
  res.json({ ok: true, status });
});

app.post('/api/admin/promo-codes', requireAdmin, async (req, res) => {
  const b = req.body || {};
  const code = String(b.code || '').trim().toUpperCase().replace(/[^A-Z0-9_\-]/g, '').slice(0, 24);
  if (code.length < 3) return res.status(400).json({ error: 'Code must be at least 3 characters.' });
  const def = {
    code,
    amount: Math.max(1, Math.min(10000, Math.round(num(b.amount)))),
    label: sanitize(b.label || 'Custom Bonus Code', 60),
    active: b.active === false ? 0 : 1,
  };
  await q(
    `INSERT INTO promo_codes (code, amount, label, active, updated_at_ms) VALUES (?,?,?,?,?)
     ON DUPLICATE KEY UPDATE amount=VALUES(amount), label=VALUES(label), active=VALUES(active), updated_at_ms=VALUES(updated_at_ms)`,
    [def.code, def.amount, def.label, def.active, Date.now()]
  );
  res.json({ ...def, active: Boolean(def.active) });
});

app.put('/api/admin/promo-codes/:code', requireAdmin, async (req, res) => {
  const code = String(req.params.code || '').toUpperCase().slice(0, 24);
  await q('UPDATE promo_codes SET active=?, updated_at_ms=? WHERE code=?', [req.body?.active === false ? 0 : 1, Date.now(), code]);
  res.json({ ok: true });
});

app.delete('/api/admin/promo-codes/:code', requireAdmin, async (req, res) => {
  const code = String(req.params.code || '').toUpperCase().slice(0, 24);
  await q('DELETE FROM promo_codes WHERE code=?', [code]);
  res.json({ ok: true });
});

app.post('/api/admin/promo-codes/seed', requireAdmin, async (_req, res) => {
  for (const [code, amount, label, active] of PROMO_SEED) {
    await q(
      `INSERT INTO promo_codes (code, amount, label, active, updated_at_ms) VALUES (?,?,?,?,?)
       ON DUPLICATE KEY UPDATE amount=VALUES(amount), label=VALUES(label), active=VALUES(active), updated_at_ms=VALUES(updated_at_ms)`,
      [code, amount, label, active, Date.now()]
    );
  }
  const rows = await q('SELECT * FROM promo_codes ORDER BY code ASC LIMIT 50');
  res.json(rows.map(promoOf));
});

app.get('/api/admin/support-tickets', requireAdmin, async (_req, res) => {
  const rows = await q('SELECT * FROM support_tickets ORDER BY created_at_ms DESC LIMIT 60');
  res.json(rows.map(ticketOf));
});

app.post('/api/admin/support-tickets/resolve', requireAdmin, async (req, res) => {
  await q('UPDATE support_tickets SET status=?, updated_at_ms=? WHERE id=?', ['resolved', Date.now(), String(req.body?.id || '')]);
  res.json({ ok: true });
});

app.delete('/api/admin/chat/:id', requireAdmin, async (req, res) => {
  await q('DELETE FROM lounge_chat WHERE id=?', [String(req.params.id || '')]);
  res.json({ ok: true });
});

app.get('/api/admin/error-logs', requireAdmin, async (_req, res) => {
  const rows = await q('SELECT * FROM error_logs ORDER BY created_at_ms DESC LIMIT 40');
  res.json(rows.map((r) => ({ id: r.id, source: r.source, message: r.message, path: r.path, createdAtMs: Number(r.created_at_ms || 0) })));
});

app.delete('/api/admin/error-logs/:id', requireAdmin, async (req, res) => {
  await q('DELETE FROM error_logs WHERE id=?', [String(req.params.id || '')]);
  res.json({ ok: true });
});


// ── Growth features: live feed, VIP, daily missions, check-in streak, referrals ──
app.get('/api/feed', async (_req, res) => {
  const rows = await q(
    `SELECT b.payout, b.bet_amount, b.game, b.created_at_ms, u.display_name FROM bets b JOIN users u ON u.id = b.owner_id
     WHERE b.outcome = 'win' AND b.payout >= 200 ORDER BY b.created_at_ms DESC LIMIT 20`
  );
  const names = await q(
    'SELECT l.display_name, u.total_wagered FROM leaderboard l LEFT JOIN users u ON u.id = l.user_id WHERE l.is_public = 1 ORDER BY l.biggest_win DESC LIMIT 50'
  );
  res.json({
    bigWins: rows.map((r) => ({
      name: r.display_name, game: r.game, payout: roundChips(r.payout), bet: roundChips(r.bet_amount),
      createdAtMs: Number(r.created_at_ms || 0),
    })),
    topPlayers: names.slice(0, 10).map((n) => ({ name: n.display_name, vip: vipOf(n.total_wagered) })),
  });
});

app.get('/api/me/growth', requireAuth, async (req, res) => {
  const s = await getSettings();
  const start = manilaDayStart();
  const dayKey = manilaDayKey();
  const [agg] = await q(
    `SELECT COUNT(*) AS rounds, COALESCE(SUM(bet_amount),0) AS wagered, COALESCE(SUM(outcome='win'),0) AS wins
     FROM bets WHERE owner_id = ? AND created_at_ms >= ?`,
    [req.user.uid, start]
  );
  const claimed = await q('SELECT code FROM redemptions WHERE owner_id = ? AND code LIKE ?', [req.user.uid, `MSN_${dayKey.replace(/-/g, '')}_%`]);
  const claimedSet = new Set(claimed.map((c) => c.code));
  const metrics = { rounds: Number(agg?.rounds || 0), wagered: roundChips(agg?.wagered), wins: Number(agg?.wins || 0) };
  const missions = MISSION_DEFS.map((m) => ({
    id: m.id, title: m.title, target: m.target, progress: Math.min(m.target, m.metric === 'wagered' ? metrics.wagered : metrics[m.metric]),
    claimed: claimedSet.has(`MSN_${dayKey.replace(/-/g, '')}_${m.id}`), reward: s.missionRewardChips,
  }));
  const row = req.user._row || {};
  const invited = await q('SELECT COUNT(*) AS c, COALESCE(SUM(CASE WHEN referral_paid = 1 THEN 1 ELSE 0 END),0) AS done FROM users WHERE referred_by = ?', [req.user.uid]);
  const earned = await q("SELECT COALESCE(SUM(amount),0) AS a FROM transactions WHERE owner_id = ? AND type = 'referral_reward'", [req.user.uid]);
  res.json({
    enabled: { missions: s.selfCreditEnabled && s.missionEnabled, checkin: s.selfCreditEnabled && s.missionEnabled, referral: s.referralEnabled },
    missions,
    checkin: {
      claimedToday: row.checkin_day === dayKey,
      streakDays: Number(row.streak_days || 0),
      reward: s.checkinRewardChips,
    },
    referral: {
      code: row.referral_code || referralCodeFor(req.user.uid),
      referredBy: row.referred_by || '',
      invited: Number(invited[0]?.c || 0),
      qualified: Number(invited[0]?.done || 0),
      earned: roundChips(earned[0]?.a || 0),
      reward: s.referralRewardChips,
      requiresTurnover: true,
    },
    vip: vipOf(row.total_wagered),
  });
});

app.post('/api/me/missions/claim', requireAuth, async (req, res) => {
  const s = await getSettings();
  if (!s.selfCreditEnabled || !s.missionEnabled) return res.status(403).json({ error: 'Daily missions are currently disabled.' });
  const def = MISSION_DEFS.find((m) => m.id === String(req.body?.id || ''));
  if (!def) return res.status(400).json({ error: 'Unknown mission.' });
  const start = manilaDayStart();
  const code = `MSN_${manilaDayKey().replace(/-/g, '')}_${def.id}`;
  const result = await withTx(async (tx) => {
    const [agg] = await tx.q(
      `SELECT COUNT(*) AS rounds, COALESCE(SUM(bet_amount),0) AS wagered, COALESCE(SUM(outcome='win'),0) AS wins
       FROM bets WHERE owner_id = ? AND created_at_ms >= ?`,
      [req.user.uid, start]
    );
    const metrics = { rounds: Number(agg?.rounds || 0), wagered: roundChips(agg?.wagered), wins: Number(agg?.wins || 0) };
    if (metrics[def.metric] < def.target) return { error: 'Mission not complete yet.' };
    const dup = await tx.q('SELECT 1 FROM redemptions WHERE owner_id = ? AND code = ? LIMIT 1', [req.user.uid, code]);
    if (dup.length) return { error: 'Already claimed today.' };
    await tx.q('INSERT INTO redemptions (owner_id, code, amount, created_at_ms) VALUES (?,?,?,?)', [req.user.uid, code, s.missionRewardChips, Date.now()]);
    const rows = await tx.q('SELECT balance FROM users WHERE id = ? LIMIT 1 FOR UPDATE', [req.user.uid]);
    const nextBal = Math.min(1000000000, roundChips(num(rows[0].balance) + s.missionRewardChips));
    await tx.q('UPDATE users SET balance=?, updated_at_ms=? WHERE id=?', [nextBal, Date.now(), req.user.uid]);
    await tx.q('UPDATE leaderboard SET balance=?, updated_at_ms=? WHERE user_id=?', [nextBal, Date.now(), req.user.uid]);
    await tx.q('INSERT INTO transactions (id, owner_id, type, amount, balance_after, note, created_at_ms) VALUES (?,?,?,?,?,?,?)',
      [makeId('tx'), req.user.uid, 'mission_reward', s.missionRewardChips, nextBal, sanitize(`Daily mission: ${def.title}`, 120), Date.now()]);
    return { ok: true, amount: s.missionRewardChips, balance: nextBal };
  });
  if (result.error) return res.status(400).json({ error: result.error });
  res.json(result);
});

app.post('/api/me/checkin', requireAuth, async (req, res) => {
  const s = await getSettings();
  if (!s.selfCreditEnabled || !s.missionEnabled) return res.status(403).json({ error: 'Daily check-in is currently disabled.' });
  const today = manilaDayKey();
  const yesterday = manilaDayKey(Date.now() - 86400000);
  const now = Date.now();
  const result = await withTx(async (tx) => {
    const rows = await tx.q('SELECT checkin_day, streak_days, balance FROM users WHERE id = ? LIMIT 1 FOR UPDATE', [req.user.uid]);
    const u = rows[0];
    if (u.checkin_day === today) return { error: 'Already checked in today. Come back tomorrow!' };
    const streak = u.checkin_day === yesterday ? Number(u.streak_days || 0) + 1 : 1;
    const nextBal = Math.min(1000000000, roundChips(num(u.balance) + s.checkinRewardChips));
    await tx.q('UPDATE users SET checkin_day=?, streak_days=?, balance=?, updated_at_ms=? WHERE id=?', [today, streak, nextBal, now, req.user.uid]);
    await tx.q('UPDATE leaderboard SET balance=?, updated_at_ms=? WHERE user_id=?', [nextBal, now, req.user.uid]);
    if (s.checkinRewardChips > 0) {
      await tx.q('INSERT INTO transactions (id, owner_id, type, amount, balance_after, note, created_at_ms) VALUES (?,?,?,?,?,?,?)',
        [makeId('tx'), req.user.uid, 'checkin_reward', s.checkinRewardChips, nextBal, `Daily check-in · day ${streak} streak`, now]);
    }
    return { ok: true, streakDays: streak, amount: s.checkinRewardChips, balance: nextBal };
  });
  if (result.error) return res.status(400).json({ error: result.error });
  res.json(result);
});

app.post('/api/me/referral', requireAuth, async (req, res) => {
  const s = await getSettings();
  if (!s.referralEnabled) return res.status(403).json({ error: 'Referral program is currently closed.' });
  const code = String(req.body?.code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
  if (code.length < 4) return res.status(400).json({ error: 'Enter a valid referral code.' });
  if (code === referralCodeFor(req.user.uid) || code === req.user._row?.referral_code) return res.status(400).json({ error: 'You cannot refer yourself.' });
  if (req.user._row?.referred_by) return res.status(400).json({ error: 'A referral code is already linked to your account.' });
  const rows = await q('SELECT id FROM users WHERE referral_code = ? LIMIT 1', [code]);
  if (!rows.length) return res.status(404).json({ error: 'Referral code not found.' });
  const upd = await q("UPDATE users SET referred_by = ? WHERE id = ? AND referred_by = ''", [rows[0].id, req.user.uid]);
  if (!upd.affectedRows) return res.status(400).json({ error: 'A referral code is already linked to your account.' });
  res.json({ ok: true, referredBy: rows[0].id });
});

// Anti-cheat signals for the admin console
app.get('/api/admin/cheat-flags', requireAdmin, async (_req, res) => {
  const hourAgo = Date.now() - 3600000;
  const dayAgo = Date.now() - 86400000;
  const [wallets, bursts, newWd] = await Promise.all([
    q(`SELECT SUBSTRING_INDEX(SUBSTRING_INDEX(note, '(', -1), ')', 1) AS handle,
              COUNT(DISTINCT owner_id) AS users, GROUP_CONCAT(DISTINCT owner_id) AS uids, GROUP_CONCAT(DISTINCT display_name) AS names
       FROM cashier_requests WHERE type = 'withdrawal' AND note LIKE '%(%'
       GROUP BY handle HAVING users > 1 LIMIT 20`),
    q(`SELECT owner_id, u.display_name, COUNT(*) AS bets, COALESCE(SUM(bet_amount),0) AS wagered
       FROM bets b JOIN users u ON u.id = b.owner_id WHERE b.created_at_ms >= ?
       GROUP BY owner_id, u.display_name HAVING bets >= 100 LIMIT 20`, [hourAgo]),
    q(`SELECT r.display_name, r.amount, r.status, u.created_at_ms FROM cashier_requests r JOIN users u ON u.id = r.owner_id
       WHERE r.type = 'withdrawal' AND u.created_at_ms >= ? LIMIT 20`, [dayAgo]),
  ]);
  const flags = [];
  for (const w of wallets) flags.push({
    type: 'shared_wallet', severity: 'high', title: 'E-wallet shared by multiple accounts',
    detail: `${w.users} accounts use ${w.handle}: ${String(w.names || '').slice(0, 140)}`, uids: String(w.uids || '').split(','),
  });
  for (const b of bursts) flags.push({
    type: 'bet_burst', severity: 'medium', title: 'High-frequency betting (possible bot)',
    detail: `${b.display_name}: ${b.bets} bets (${roundChips(b.wagered)} chips) in the last hour`, uids: [b.owner_id],
  });
  for (const w of newWd) flags.push({
    type: 'new_account_withdrawal', severity: 'high', title: 'Withdrawal from an account under 24h old',
    detail: `${w.display_name}: ${roundChips(w.amount)} chips (${w.status})`, uids: [],
  });
  res.json(flags);
});

// Admin event feed (new signups, deposits, withdrawals) for desktop/browser notifications
app.get('/api/admin/events', requireAdmin, async (req, res) => {
  const since = Math.max(0, num(req.query?.since));
  const [signups, cash] = await Promise.all([
    q('SELECT id, display_name, email, created_at_ms FROM users WHERE created_at_ms > ? ORDER BY created_at_ms DESC LIMIT 30', [since]),
    q('SELECT * FROM cashier_requests WHERE created_at_ms > ? ORDER BY created_at_ms DESC LIMIT 30', [since]),
  ]);
  const events = [
    ...signups.map((u) => ({ id: `signup:${u.id}`, kind: 'signup', title: 'New sign-up', detail: `${u.display_name}${u.email ? ` · ${u.email}` : ''}`, createdAtMs: Number(u.created_at_ms) })),
    ...cash.map((r) => ({
      id: `cashier:${r.id}:${r.status}`, kind: r.type === 'deposit' ? 'deposit' : 'withdrawal', status: r.status,
      title: r.type === 'deposit' ? `Deposit ${r.status === 'pending' ? 'request' : r.status}` : `Withdrawal ${r.status === 'pending' ? 'request' : r.status}`,
      detail: `${r.display_name} · ${roundChips(r.amount)} chips · ${r.reference_code}`, createdAtMs: Number(r.created_at_ms || r.updated_at_ms),
    })),
  ].sort((a, b) => b.createdAtMs - a.createdAtMs).slice(0, 40);
  res.json({ serverNowMs: Date.now(), events });
});

// API 404 for unknown /api routes (before SPA fallback)
app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found.' }));

// Static frontend (production) + Vite dev middleware
async function serveFrontend() {
  const distDir = path.join(ROOT, 'dist');
  const hasDist = fs.existsSync(path.join(distDir, 'index.html'));
  if (process.env.NODE_ENV === 'production' && hasDist) {
    app.use(express.static(distDir, { index: false }));
    // Express 5 requires a named wildcard ('/*splat'); a bare '*' throws PathError at startup.
    app.get('/*splat', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/manus-')) return next();
      return res.sendFile(path.join(distDir, 'index.html'));
    });
    console.log('[rvision] serving production dist/');
    return;
  }
  try {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      root: ROOT,
      server: { middlewareMode: true, hmr: process.env.DISABLE_HMR !== 'true' },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    console.log('[rvision] vite dev middleware attached');
  } catch (err) {
    console.error('[rvision] vite dev failed, falling back to static:', err);
    if (hasDist) {
      app.use(express.static(distDir, { index: false }));
      app.get('/*splat', (req, res, next) => {
        if (req.path.startsWith('/api/')) return next();
        return res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }
}

async function main() {
  await migrate();
  console.log('[rvision] database ready');
  await serveFrontend();
  app.use((err, _req, res, _next) => {
    console.error('[rvision] unhandled:', err);
    if (!res.headersSent) res.status(500).json({ error: 'Server error.' });
  });
  app.listen(PORT, HOST, () => console.log(`[rvision] listening on ${HOST}:${PORT}`));
}

main().catch((err) => {
  console.error('[rvision] fatal:', err);
  process.exit(1);
});
