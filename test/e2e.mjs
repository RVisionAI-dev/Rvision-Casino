// Isolated E2E: manus-webdev-test run --server "node server/index.mjs" --with-auth --setup "node test/seed.mjs" -- node test/e2e.mjs
import fs from 'node:fs';
import crypto from 'node:crypto';

const BASE = process.env.MANUS_WEBDEV_TEST_BASE_URL;
if (!BASE) { console.error('MANUS_WEBDEV_TEST_BASE_URL missing'); process.exit(2); }
const results = [];
function check(name, cond, extra = '') {
  results.push({ name, pass: Boolean(cond) });
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + String(extra).slice(0, 220) : ''}`);
}
function cookieHeader(storagePath) {
  const state = JSON.parse(fs.readFileSync(storagePath, 'utf8'));
  return (state.cookies || []).map((c) => `${c.name}=${c.value}`).join('; ');
}
const userCookie = cookieHeader(process.env.MANUS_E2E_USER_STORAGE_STATE);
const adminCookie = cookieHeader(process.env.MANUS_E2E_ADMIN_STORAGE_STATE);

// Mint a session cookie for an extra seeded identity using the isolated test signing secret.
function sessionCookieFor(openId) {
  const secret = process.env.MANUS_JWT_SECRET;
  if (!secret) throw new Error('MANUS_JWT_SECRET missing');
  const [, payload] = fs.readFileSync(process.env.MANUS_E2E_USER_TOKEN_FILE, 'utf8').trim().split('.');
  const { appId } = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  const now = Math.floor(Date.now() / 1000);
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const head = b64({ alg: 'HS256', typ: 'JWT' });
  const body = b64({ appId, openId, name: openId, iat: now, exp: now + 3600 });
  const sig = crypto.createHmac('sha256', secret).update(`${head}.${body}`).digest('base64url');
  return `webdev_app_session=${head}.${body}.${sig}`;
}
const newCookie = sessionCookieFor('e2e_new');
const earlyCookie = sessionCookieFor('e2e_early');
const zeroCookie = sessionCookieFor('e2e_zero');
const zero2Cookie = sessionCookieFor('e2e_zero2');

async function call(method, path, cookie, body) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    redirect: 'manual',
  });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch { data = text.slice(0, 200); }
  return { status: res.status, data };
}
const uidOf = (r) => r.data?.user?.uid;

const health = await call('GET', '/api/health', '');
check('health', health.status === 200 && health.data?.ok === true);

const unauth = await call('GET', '/api/me/bootstrap', '');
check('unauthenticated bootstrap rejected (401)', unauth.status === 401, unauth.status);

// --- New accounts start at 0 ---
const bootNew = await call('GET', '/api/me/bootstrap', newCookie);
check('new player bootstrap 200', bootNew.status === 200, JSON.stringify(bootNew.data).slice(0, 160));
check('new player gets 500 registration bonus (starts at 0 otherwise)', bootNew.data?.profile?.balance === 500 && bootNew.data?.profile?.bonusBalance === 500, JSON.stringify(bootNew.data?.profile).slice(0, 200));
check('new player turnover = 500 x 45 = 22500', bootNew.data?.profile?.turnoverRequired === 22500 && bootNew.data?.profile?.turnoverDone === 0, `${bootNew.data?.profile?.turnoverRequired}/${bootNew.data?.profile?.turnoverDone}`);
check('signup bonus in player ledger', bootNew.data?.transactions?.some((t) => t.type === 'signup_bonus' && t.amount === 500), JSON.stringify(bootNew.data?.transactions?.[0]));
const bootNew2 = await call('GET', '/api/me/bootstrap', newCookie);
check('wallet creation is idempotent', bootNew2.data?.profile?.balance === 500, bootNew2.data?.profile?.balance);

// --- Admin-only credit: self-credit is off by default ---
const settings0 = await call('GET', '/api/config/platform-settings', '');
check('self-credit off by default', settings0.data?.selfCreditEnabled === false, JSON.stringify(settings0.data));
check('starting chips default 0', settings0.data?.welcomeChips === 0, settings0.data?.welcomeChips);

const faucet = await call('POST', '/api/me/claim-chips', newCookie, { kind: 'reload_bonus' });
check('player cannot self-credit (403)', faucet.status === 403, faucet.status + ' ' + JSON.stringify(faucet.data));
const promo = await call('POST', '/api/me/promo-redeem', newCookie, { code: 'RVISION500' });
check('promo redemption blocked while self-credit off', promo.data?.ok === false, JSON.stringify(promo.data));

const zeroUid = uidOf(await call('GET', '/api/me/bootstrap', zeroCookie));
await call('POST', '/api/admin/adjust-balance', adminCookie, { targetUid: zeroUid, delta: -500, reason: 'e2e drain' });
const brokeBet = await call('POST', '/api/me/settle', zeroCookie, { game: 'mines', betAmount: 100, payout: 0, outcome: 'loss' });
check('zero-balance player cannot bet', brokeBet.status === 409, brokeBet.status);
const withdrawLocked = await call('POST', '/api/me/cashier-requests', newCookie, { type: 'withdrawal', amount: 100, channel: 'demo_ewallet', note: 'e2e wd' });
check('withdrawal blocked until 45x turnover met', withdrawLocked.status === 400 && /Turnover/.test(withdrawLocked.data?.error || ''), JSON.stringify(withdrawLocked.data).slice(0, 200));

// --- Admin credits a player ---
const newUid = uidOf(bootNew);
const adminCredit = await call('POST', '/api/admin/adjust-balance', adminCookie, { targetUid: newUid, delta: 1000, reason: 'e2e admin credit' });
check('admin credit succeeds', adminCredit.status === 200 && adminCredit.data?.balance === 1500, JSON.stringify(adminCredit.data));
const bootNew3 = await call('GET', '/api/me/bootstrap', newCookie);
check('player sees admin credit', bootNew3.data?.profile?.balance === 1500, bootNew3.data?.profile?.balance);
check('admin credit in player ledger',
  bootNew3.data?.transactions?.some((t) => t.type === 'admin_credit' && t.amount === 1000),
  JSON.stringify(bootNew3.data?.transactions?.[0]));
const playerCannotCredit = await call('POST', '/api/admin/adjust-balance', newCookie, { targetUid: newUid, delta: 5000, reason: 'self' });
check('player cannot call admin credit (403)', playerCannotCredit.status === 403, playerCannotCredit.status);

// --- Betting rules ---
const win = await call('POST', '/api/me/settle', newCookie, { game: 'mines', betAmount: 100, payout: 200, outcome: 'win', summary: 'win' });
check('win settles', win.status === 200 && win.data?.balance === 1600, JSON.stringify(win.data).slice(0, 160));
const loss = await call('POST', '/api/me/settle', newCookie, { game: 'mines', betAmount: 100, payout: 0, outcome: 'loss' });
check('loss settles', loss.status === 200 && loss.data?.balance === 1500, loss.data?.balance);
check('turnover tracks wagered chips', loss.data?.turnoverDone === 200 && loss.data?.turnoverRequired === 22500, JSON.stringify(loss.data));
await call('POST', '/api/admin/adjust-balance', adminCookie, { targetUid: 'e2e_admin', delta: 1000, reason: 'admin seed' });
const adminWd = await call('POST', '/api/me/cashier-requests', adminCookie, { type: 'withdrawal', amount: 10, channel: 'demo_ewallet', note: 'adm wd' });
check('admin (no bonus) can withdraw without turnover', adminWd.status === 200, JSON.stringify(adminWd.data).slice(0, 160));
// Partial payouts below stake (e.g. low slot lines) settle as a loss that
// still pays the returned amount; the server derives outcome from amounts.
const partialLoss = await call('POST', '/api/me/settle', newCookie, { game: 'fortune_gems', betAmount: 100, payout: 40, outcome: 'loss' });
check('partial payout below stake settles (loss with return)', partialLoss.status === 200 && partialLoss.data?.payout === 40 && partialLoss.data?.balance === 1440, JSON.stringify(partialLoss.data).slice(0, 160));
const mislabelledWin = await call('POST', '/api/me/settle', newCookie, { game: 'mines', betAmount: 100, payout: 500, outcome: 'loss' });
check('payout above stake normalized to win', mislabelledWin.status === 200 && mislabelledWin.data?.payout === 500 && mislabelledWin.data?.balance === 1840, JSON.stringify(mislabelledWin.data).slice(0, 160));

// --- Cashier: bonus is server-enforced off ---
const cashier = await call('POST', '/api/me/cashier-requests', newCookie, {
  type: 'deposit', channel: 'promo_500', amount: 1000, bonusAmount: 500, note: 'e2e deposit',
});
check('deposit request created', cashier.status === 200 && Boolean(cashier.data?.id), JSON.stringify(cashier.data).slice(0, 160));
check('client-supplied bonus stripped', cashier.data?.bonusAmount === 0, cashier.data?.bonusAmount);
const review = await call('POST', '/api/admin/cashier-review', adminCookie, { id: cashier.data?.id, decision: 'approved', adminNote: 'e2e approve' });
check('admin approves deposit', review.status === 200 && review.data?.credited === 1000 && review.data?.bonus === 500, JSON.stringify(review.data));
const bootNew4 = await call('GET', '/api/me/bootstrap', newCookie);
check('approved deposit credits player + 500 deposit bonus', bootNew4.data?.profile?.balance === 3340, bootNew4.data?.profile?.balance);
check('deposit bonus locked behind 20x turnover (32500 total)', bootNew4.data?.profile?.turnoverRequired === 32500, bootNew4.data?.profile?.turnoverRequired);
const reReview = await call('POST', '/api/admin/cashier-review', adminCookie, { id: cashier.data?.id, decision: 'approved' });
check('double approval rejected (no double credit)', reReview.status === 404, reReview.status);
const cashier2 = await call('POST', '/api/me/cashier-requests', newCookie, { type: 'deposit', channel: 'demo_ewallet', amount: 1000, note: 'e2e deposit 2' });
const review2 = await call('POST', '/api/admin/cashier-review', adminCookie, { id: cashier2.data?.id, decision: 'approved', creditAmount: 750, bonusAmount: 0 });
const bootNew5 = await call('GET', '/api/me/bootstrap', newCookie);
check('admin can set custom credit + no bonus on approval', review2.data?.credited === 750 && review2.data?.bonus === 0 && bootNew5.data?.profile?.balance === 4090, JSON.stringify(review2.data) + ' ' + bootNew5.data?.profile?.balance);
check('deposit + bonus logged in ledger', bootNew5.data?.transactions?.some((x) => x.type === 'deposit') && bootNew5.data?.transactions?.some((x) => x.type === 'deposit_bonus'), JSON.stringify(bootNew5.data?.transactions?.slice(0, 3)));

// --- Monitoring ---
const ov = await call('GET', '/api/admin/overview', adminCookie);
check('admin overview 200', ov.status === 200 && Boolean(ov.data?.players), ov.status);
check('overview counts players', ov.data?.players?.total >= 25, ov.data?.players?.total);
check('overview counts online (presence tracking)', ov.data?.players?.online >= 2, ov.data?.players?.online);
check('overview reports pending cashier zero', ov.data?.cashier?.pendingDeposits === 0, JSON.stringify(ov.data?.cashier));
check('overview reports settings', ov.data?.settings?.selfCreditEnabled === false, JSON.stringify(ov.data?.settings));
const ovPlayer = await call('GET', '/api/admin/overview', newCookie);
check('overview blocked for players (403)', ovPlayer.status === 403, ovPlayer.status);

// --- Suspension ---
const banSelf = await call('POST', '/api/admin/player-status', adminCookie, { uid: 'e2e_admin', status: 'banned' });
check('admin cannot suspend self', banSelf.status === 400, banSelf.status);
const ban = await call('POST', '/api/admin/player-status', adminCookie, { uid: newUid, status: 'banned', reason: 'e2e test' });
check('admin suspends player', ban.status === 200 && ban.data?.status === 'banned', JSON.stringify(ban.data));
const bannedBoot = await call('GET', '/api/me/bootstrap', newCookie);
check('suspended player is blocked (403)', bannedBoot.status === 403, bannedBoot.status);
const bannedBet = await call('POST', '/api/me/settle', newCookie, { game: 'mines', betAmount: 1, payout: 0, outcome: 'loss' });
check('suspended player cannot bet', bannedBet.status === 403, bannedBet.status);
const unban = await call('POST', '/api/admin/player-status', adminCookie, { uid: newUid, status: 'active' });
const afterUnban = await call('GET', '/api/me/bootstrap', newCookie);
check('reinstated player regains access', unban.status === 200 && afterUnban.status === 200, afterUnban.status);

// --- Admin data includes status/presence ---
const adm = await call('GET', '/api/admin/data', adminCookie);
const listed = adm.data?.users?.find((u) => u.uid === newUid);
check('admin data lists status + lastSeen', Boolean(listed) && listed.status === 'active' && listed.lastSeenMs > 0, JSON.stringify(listed));

// --- Control: admin can re-enable self-credit, then turn it back off ---
const on = await call('PUT', '/api/admin/platform-settings', adminCookie, {
  promo500Enabled: true, hourlyFaucetChips: 2500, targetRtp: 96.5, maintenanceBanner: '',
  selfCreditEnabled: true, signupsOpen: true, welcomeChips: 0,
});
check('admin enables self-credit', on.status === 200, JSON.stringify(on.data));
const faucetOn = await call('POST', '/api/me/claim-chips', newCookie, { kind: 'promo_match_bonus' });
check('self-credit works when enabled', faucetOn.status === 200, faucetOn.status + ' ' + JSON.stringify(faucetOn.data).slice(0, 120));
const off = await call('PUT', '/api/admin/platform-settings', adminCookie, {
  promo500Enabled: true, hourlyFaucetChips: 2500, targetRtp: 96.5, maintenanceBanner: '',
  selfCreditEnabled: false, signupsOpen: true, welcomeChips: 0,
});
const faucetOff = await call('POST', '/api/me/claim-chips', newCookie, { kind: 'promo_match_bonus' });
check('admin disables self-credit again', off.status === 200 && faucetOff.status === 403, faucetOff.status);

// --- Every registered player is paid exactly what the round reports (no forced losses) ---
const bootEarly = await call('GET', '/api/me/bootstrap', earlyCookie);
check('oldest player also receives signup bonus', bootEarly.data?.profile?.balance === 500, bootEarly.data?.profile?.balance);
const earlyWin = await call('POST', '/api/me/settle', earlyCookie, { game: 'roulette', betAmount: 100, payout: 5000, outcome: 'win', summary: 'wheel ×50' });
check('oldest player is paid their reported win', earlyWin.status === 200 && earlyWin.data?.balance === 5400 && earlyWin.data?.payout === 5000, JSON.stringify(earlyWin.data));
const earlyBoot2 = await call('GET', '/api/me/bootstrap', earlyCookie);
check('oldest player ledger records the win', earlyBoot2.data?.bets?.[0]?.outcome === 'win' && earlyBoot2.data?.bets?.[0]?.payout === 5000, JSON.stringify(earlyBoot2.data?.bets?.[0]).slice(0, 200));
for (const f of ['e2e_fill_19', 'e2e_fill_20']) await call('GET', '/api/me/bootstrap', sessionCookieFor(f));
const fillWin20 = await call('POST', '/api/me/settle', sessionCookieFor('e2e_fill_19'), { game: 'super_ace', betAmount: 100, payout: 5000, outcome: 'win' });
check('20th registered player is paid their reported win', fillWin20.status === 200 && fillWin20.data?.balance === 5400, JSON.stringify(fillWin20.data));
const fillPartial = await call('POST', '/api/me/settle', sessionCookieFor('e2e_fill_20'), { game: 'roulette', betAmount: 100, payout: 50, outcome: 'loss' });
check('partial return (×0.5) is paid and recorded as a loss', fillPartial.status === 200 && fillPartial.data?.payout === 50 && fillPartial.data?.balance === 450, JSON.stringify(fillPartial.data));
const admWin = await call('POST', '/api/me/settle', adminCookie, { game: 'super_ace', betAmount: 10, payout: 2000, outcome: 'win' });
check('admin win settles normally', admWin.status === 200 && admWin.data?.balance >= 1000 + 1990, JSON.stringify(admWin.data));

// --- Signup promo is configurable by admin ---
const promoPut = await call('PUT', '/api/admin/platform-settings', adminCookie, { signupBonusEnabled: true, signupBonusChips: 800, signupTurnoverX: 45 });
const s2 = await call('GET', '/api/config/platform-settings', '');
check('signup promo settings roundtrip', promoPut.status === 200 && s2.data?.signupBonusChips === 800 && s2.data?.signupTurnoverX === 45, JSON.stringify(s2.data));
const bootZero2 = await call('GET', '/api/me/bootstrap', zero2Cookie);
check('new signup follows promo settings', bootZero2.data?.profile?.balance === 800 && bootZero2.data?.profile?.turnoverRequired === 36000, JSON.stringify(bootZero2.data?.profile).slice(0, 200));
const playerPromoPut = await call('PUT', '/api/admin/platform-settings', newCookie, { signupBonusChips: 99999 });
check('players cannot change promo (403)', playerPromoPut.status === 403, playerPromoPut.status);
await call('PUT', '/api/admin/platform-settings', adminCookie, { signupBonusEnabled: true, signupBonusChips: 500, signupTurnoverX: 45 });

// --- Per-game max win (admin engine setting) ---
await call('PUT', '/api/admin/game-config', adminCookie, { gameId: 'mines', minBet: 1, maxBet: 1000, rtpDisplay: 96, maxWin: 150 });
const cappedWin = await call('POST', '/api/me/settle', newCookie, { game: 'mines', betAmount: 100, payout: 2000, outcome: 'win' });
check('max win caps payout server-side', cappedWin.status === 200 && cappedWin.data?.payout === 150 && cappedWin.data?.balance === 5140, JSON.stringify(cappedWin.data));
const cfg = await call('GET', '/api/config/game-configs', '');
check('max win exposed in game configs', cfg.data?.mines?.maxWin === 150, cfg.data?.mines?.maxWin);
await call('PUT', '/api/admin/game-config', adminCookie, { gameId: 'mines', minBet: 1, maxBet: 1000, rtpDisplay: 96, maxWin: 0 });

// --- Growth: missions, check-in, VIP, live feed ---
const g1 = await call('GET', '/api/me/growth', newCookie);
check('growth endpoint 200 with missions', g1.status === 200 && g1.data?.missions?.length === 3, JSON.stringify(g1.data).slice(0, 200));
check('missions disabled while self-credit off', g1.data?.enabled?.missions === false, JSON.stringify(g1.data?.enabled));
const vip = g1.data?.vip;
check('VIP level from wagered volume', vip?.name === 'Bronze' && vip?.nextName === 'Silver', JSON.stringify(vip));
check('referral code issued', /^RV[A-F0-9]{6}$/.test(g1.data?.referral?.code || ''), g1.data?.referral?.code);
const ckOff = await call('POST', '/api/me/checkin', newCookie, {});
check('check-in blocked while self-credit off (403)', ckOff.status === 403, ckOff.status);
await call('PUT', '/api/admin/platform-settings', adminCookie, { selfCreditEnabled: true, missionEnabled: true, missionRewardChips: 100, checkinRewardChips: 50 });
const ck1 = await call('POST', '/api/me/checkin', newCookie, {});
check('check-in credits reward + streak', ck1.status === 200 && ck1.data?.streakDays === 1 && ck1.data?.amount === 50, JSON.stringify(ck1.data));
const ck2 = await call('POST', '/api/me/checkin', newCookie, {});
check('check-in once per day (400)', ck2.status === 400, ck2.status);
const mc = await call('POST', '/api/me/missions/claim', newCookie, { id: 'wager2k' });
check('incomplete mission cannot be claimed', mc.status === 400, JSON.stringify(mc.data));
const feed = await call('GET', '/api/feed', '');
check('live feed 200', feed.status === 200 && Array.isArray(feed.data?.bigWins), feed.status);
await call('PUT', '/api/admin/platform-settings', adminCookie, { selfCreditEnabled: false });

// --- Referral reward paid only after the invitee completes turnover ---
await call('PUT', '/api/admin/platform-settings', adminCookie, { signupTurnoverX: 1, signupBonusChips: 500, referralEnabled: true, referralRewardChips: 200 });
const refCookie = sessionCookieFor('e2e_ref');
const refBoot = await call('GET', '/api/me/bootstrap', refCookie);
check('referee starts with 500 + 500 turnover', refBoot.data?.profile?.balance === 500 && refBoot.data?.profile?.turnoverRequired === 500, `${refBoot.status} ${String(JSON.stringify(refBoot.data ?? null)).slice(0, 200)}`);
const inviterCode = (await call('GET', '/api/me/growth', newCookie)).data?.referral?.code;
const selfRef = await call('POST', '/api/me/referral', refCookie, { code: 'RVZZZZZZ' });
check('invalid referral code rejected', selfRef.status === 404, selfRef.status);
const link = await call('POST', '/api/me/referral', refCookie, { code: inviterCode });
check('referral code links to inviter', link.status === 200, JSON.stringify(link.data));
const link2 = await call('POST', '/api/me/referral', refCookie, { code: inviterCode });
check('referral code can only be linked once', link2.status === 400, link2.status);
const beforeInviter = (await call('GET', '/api/me/bootstrap', newCookie)).data?.profile?.balance;
for (let i = 0; i < 5; i += 1) await call('POST', '/api/me/settle', refCookie, { game: 'limbo', betAmount: 100, payout: 0, outcome: 'loss' });
const inviterAfter = await call('GET', '/api/me/bootstrap', newCookie);
check('inviter paid 200 once referee turnover completes', inviterAfter.data?.profile?.balance === beforeInviter + 200 && inviterAfter.data?.transactions?.some((x) => x.type === 'referral_reward' && x.amount === 200), `${beforeInviter} -> ${inviterAfter.data?.profile?.balance}`);
const refGrowth = await call('GET', '/api/me/growth', newCookie);
check('growth shows qualified referral', refGrowth.data?.referral?.qualified >= 1 && refGrowth.data?.referral?.earned === 200, JSON.stringify(refGrowth.data?.referral));
await call('PUT', '/api/admin/platform-settings', adminCookie, { signupTurnoverX: 45, signupBonusChips: 500 });

// --- Admin alerts: events feed + anti-cheat ---
const ev = await call('GET', `/api/admin/events?since=${Date.now() - 600000}`, adminCookie);
check('admin events include signups and deposits', ev.status === 200 && ev.data?.events?.some((e) => e.kind === 'signup') && ev.data?.events?.some((e) => e.kind === 'deposit'), JSON.stringify(ev.data?.events?.slice(0, 2)));
const evPlayer = await call('GET', '/api/admin/events', newCookie);
check('events blocked for players (403)', evPlayer.status === 403, evPlayer.status);
const flags = await call('GET', '/api/admin/cheat-flags', adminCookie);
check('cheat flags endpoint 200', flags.status === 200 && Array.isArray(flags.data), flags.status);

// --- Community / prefs still work ---
const chat = await call('POST', '/api/me/chat', userCookie, { text: 'hello lounge', author: 'E2E Tester' });
check('chat post', chat.status === 200, chat.status);
const prefsPut = await call('PUT', '/api/me/prefs', userCookie, { lang: 'tl', frameColor: '#FF0000', favorites: ['mines'] });
const prefs = await call('GET', '/api/me/prefs', userCookie);
check('prefs roundtrip', prefsPut.status === 200 && prefs.data?.lang === 'tl', JSON.stringify(prefs.data).slice(0, 120));
const lb = await call('GET', '/api/leaderboard', '');
check('leaderboard lists credited player', Array.isArray(lb.data) && lb.data.some((r) => r.userId === newUid));

const root = await fetch(`${BASE}/`, { redirect: 'manual' });
check('SPA root 200 html', root.status === 200 && (root.headers.get('content-type') || '').includes('text/html'), root.status);
const routes = await fetch(`${BASE}/manus-routes.json`);
check('manus-routes.json 200 json', routes.status === 200 && (routes.headers.get('content-type') || '').includes('json'), routes.status);

// --- GCash deposit QR asset (cropped QR only) ---
const qr = await fetch(`${BASE}/assets/gcash-qr.png`);
const qrBytes = qr.ok ? Buffer.from(await qr.arrayBuffer()) : Buffer.alloc(0);
const isPng = qrBytes.length > 8 && qrBytes[0] === 0x89 && qrBytes[1] === 0x50 && qrBytes[2] === 0x4e && qrBytes[3] === 0x47;
check('GCash QR asset served (PNG, substantial size)', qr.status === 200 && isPng && qrBytes.length > 50000, `${qr.status} ${qrBytes.length} bytes`);

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
