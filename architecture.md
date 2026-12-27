# Rvision Casino — Architecture (Manus migration)

## Source
Google AI Studio export (`rvision-source.zip`): React 19 + Vite 8 + Tailwind 4 + `vite-plugin-pwa`.
Firebase Auth + Firestore (`coastal-outpost-s4flp`) replaced by Manus-managed MySQL + Manus OAuth.
All games, views, styles, and localStorage guest behavior are preserved unchanged.

## Design (preserved from source)
- **Movement:** Grand virtual casino salon — deep emerald-black surfaces, antique gold accents, felt-table luxury.
- **Principles:** Quiet luxury over neon noise; provably-fair transparency; thumb-first mobile play; honest virtual-chip framing.
- **Color:** `#0C100F` base, `#F4F1EA` ivory text, `#C9A25B` antique gold (signature brand color), emerald felt accents.
- **Typography:** Cormorant Garamond (display), Plus Jakarta Sans (UI), IBM Plex Mono (numbers/chips).
- **Signature elements:** Gold rule dividers, felt-textured game tables, serif display headlines.
- **Brand essence:** A transparent, provably fair virtual casino salon for casual players. Honest, elegant, calm.

## Runtime topology
- Single Node server (`server/index.mjs`, Express 5 + `mysql2` pool) on port 3000.
- Dev: Vite middleware serves the SPA; `/api/*` handled by Express. Prod (Docker): `npm run build` → `dist/`, server serves `dist/` + `/api/*` + SPA fallback.
- Health: `GET /api/health` (unauthenticated 2xx) and `/_app/health`.

## Auth (Manus OAuth)
- Cookie `webdev_app_session` (SameSite=None; Secure) holding HS256 JWT `{openId, appId, exp}` signed with `MANUS_JWT_SECRET`.
- `GET /api/auth/login` → redirect to `$MANUS_OAUTH_PORTAL_URL/app-auth` with `state` bound to a short-lived `rv_oauth_state` cookie (nonce).
- `GET /api/auth/callback` verifies state, exchanges code via `ExchangeToken`, fetches identity via `GetUserInfo`, upserts `users` row, sets session cookie, redirects to `/`.
- Gateway-issued sessions (Preview auto-login / non-public publish) synced on first request via `GetUserInfoWithJwt` in `requireAuth`/`optionalAuth`.
- `POST /api/auth/logout` clears the cookie. `GET /api/auth/me` returns `{user, profile, isAdmin}` or `{user:null}`.
- Identity: `openId` is the stable `users.id`. Admin = `roles_admin` row, granted by stable openId only — never by email. First-admin bootstrap: `ADMIN_BOOTSTRAP_OPENIDS` env var (comma-separated openIds) is persisted into `roles_admin` on first sight; the owner account was granted directly at migration time.
- Username/mobile + password (synthetic Firebase emails) is **dropped**: Manus platform login has no password accounts. AuthModal becomes Manus sign-in + guest play. Existing Firebase accounts/passwords do not carry over; players re-sign-in with Manus (Google/Microsoft/GitHub providers available via platform when enabled + site public).

## Database (MySQL, `DATABASE_URL`)
Tables mirror Firestore collections 1:1 (names preserved):
`users`, `bets`, `transactions`, `redemptions`, `prefs`, `leaderboard`, `cashier_requests`, `promo_codes`, `game_configs`, `platform_settings`, `audit_logs`, `support_tickets`, `lounge_chat`, `error_logs`, `roles_admin`.
- Money columns `DECIMAL(14,2)`; counts `INT`; timestamps `BIGINT` ms (client `createdAtMs` semantics) plus `created_at DATETIME(3)`.
- Pool: `connectionLimit 5, maxIdle 4, idleTimeout 240000`; reads retry once on lost connection, writes are never blind-retried (the original may have committed).
- Migrations: idempotent `CREATE TABLE IF NOT EXISTS` + additive seeds guarded by `platform_settings` singleton / `ON DUPLICATE KEY UPDATE` no-overwrite. Run at server startup before listen completes (fast, local MySQL).

## API (all under `/api`, JSON)
Public: `GET /api/health`, `GET /api/auth/me`, `GET /api/leaderboard`, `GET /api/config/game-configs`, `GET /api/config/platform-settings`, `GET /api/promo-codes`, `GET /api/chat`, `GET /api/auth/login|callback|logout`.
Authed: `GET /api/me/bootstrap` (profile+bets+txs, creates wallet+welcome tx on first login), `POST /api/me/settle` (validates game ID, balance sufficiency under `SELECT ... FOR UPDATE`, payout/outcome consistency), `POST /api/me/claim-chips` (server-enforced hourly cooldown + low-balance reload eligibility), `GET/POST /api/me/cashier-requests`, `POST /api/me/support-tickets`, `GET /api/me/support-tickets`, `GET /api/me/promo-redemptions`, `POST /api/me/promo-redeem`, `GET/PUT /api/me/prefs`, `POST /api/me/chat`, `POST /api/me/error-logs`. Removed during migration hardening: `POST /api/me/claim-custom-bonus` and `POST /api/me/promo-credit` (client-authoritative money creation); the frontend equivalents are now local-only display updates.
Admin (`requireAdmin`): `GET /api/admin/data` (users+requests+audit), `POST /api/admin/cashier-review`, `POST /api/admin/adjust-balance`, `PUT /api/admin/game-config`, `PUT /api/admin/platform-settings`, promo CRUD (`POST/PUT/DELETE /api/admin/promo-codes`, `POST /api/admin/promo-codes/seed`), `GET /api/admin/support-tickets`, `POST /api/admin/support-tickets/resolve`, `DELETE /api/admin/chat/:id`, `GET /api/admin/error-logs`, `DELETE /api/admin/error-logs/:id`.

## Frontend mapping (same exported names/signatures where possible)
- `src/lib/firebase.ts` → deleted; replaced by `src/lib/api.ts` (fetch helpers, `credentials:'include'`).
- `src/lib/cloudUser.ts` (new): `CloudUser {uid, displayName, email, emailVerified}` — the `firebaseUser` replacement type.
- `useCasinoStore`: `firebaseUser`→`cloudUser` (same shape usage: `.uid/.email/.emailVerified`); `signInWithGoogle`→`startManusLogin()` (top-level nav to `/api/auth/login`); `authenticateWithCredentials`→ always `false` + message directing to Manus sign-in (kept for AuthModal compat, then removed with modal rewrite); Firestore batches→ API calls; optimistic local updates unchanged. `claimCustomBonus`/`applyPromoCredit` are local-only (no server money endpoint).
- `usePlatformOps(cloudUser, profile)`: admin check via `/api/auth/me` `isAdmin`; all Firestore ops→ API.
- `communityCloud.ts`: same function names, HTTP-backed; `subscribeLoungeChat` becomes poll (5s) with local fallback; `fcmToken` kept as stored string, always `''` from push (browser notifications only).
- `telemetry.ts`: Firebase Analytics removed; `trackEvent` no-op (console.debug in dev); `reportClientError` posts to `/api/me/error-logs` when signed in + optional Sentry DSN kept; `getTelemetryStatus` returns `{analyticsConfigured:false, sentryConfigured, pushConfigured:false}`.
- `pushNotifications.ts`: FCM removed; requests Notification permission, returns `{granted, fcmToken:'', mode:'browser'|'denied'|'unsupported'}`.
- `AuthModal`: rewritten — "Sign in with Manus" primary button + guest note; no password fields. If embedded in iframe (Preview), show "open in new tab" guidance for provider pages (Manus provider page itself works in Preview).
- Deleted: `firebase` dep, `firebase-applet-config.json`, `firebase-blueprint.json`, `firestore.rules`, `security_spec.md` (replaced by this doc), `.env.example` Firebase keys, `metadata.json` AI Studio fields, `vercel.json`.

## PWA
`vite-plugin-pwa` retained (manifest, icons, Workbox). Service worker caches the app shell only; `/api/*` uses a `NetworkOnly` runtime-caching rule so wallet data is never stale-cached.

## Verification
- Admin credit/control: `platform_settings` gained `self_credit_enabled`, `welcome_chips`, `signups_open`, `signup_bonus_enabled`, `signup_bonus_chips`, `signup_turnover_x`; `users` gained `last_seen_ms`, `last_login_ms`, `status`, `wallet_init`, `bonus_balance`, `turnover_required`, `turnover_done` (atomic first-login wallet creation). Settings cached 5s server-side. New endpoints: `GET /api/admin/overview`, `POST /api/admin/player-status`. First-login wallet grant credits the signup bonus and sets `turnover_required = bonus × x`; settle accumulates turnover and `/api/me/cashier-requests` rejects withdrawals until turnover is met. Settle forces `outcome='loss', payout=0` for users whose registration rank (by `created_at_ms`, `id`) is ≤ 20 (admins exempt) and returns `turnoverDone/turnoverRequired`.
- Isolated E2E (`test/e2e.mjs`, run via `manus-webdev-test` with `--setup "node test/seed.mjs"`): 55/55 checks pass against an ephemeral DB — 0-start wallets (idempotent), self-credit blocked/enabled via admin switch, admin credit ledger, settle win/loss/rejections, cashier approval + server-stripped bonus, monitoring overview, suspension/reinstatement, 500-chip bonus with 45x turnover + withdrawal block, no forced losses for the oldest accounts (rule removed), partial-return rounds paid, promo settings roundtrip, promo blocking, chat/prefs/leaderboard, admin allow/deny, SPA + `/manus-routes.json`.
- Typecheck (`tsc --noEmit`) clean; production build succeeds.

## Publish
Container deploy: `Dockerfile` (node:22-alpine, `npm ci`, build, `node server/index.mjs`), `deploy.healthPath=/api/health`, `EXPOSE 3000`, honor `PORT`. No `build` static contract needed (server serves dist). Routes default to server.

## Growth addendum (Dec 2026)

New tables/columns: `platform_settings.deposit_bonus_*`, `referral_*`, `mission_*`, `checkin_reward_chips`; `users.referral_code`, `referred_by`, `referral_paid`, `checkin_day`, `streak_days`; `game_configs.max_win`; `cashier_requests.credited_amount`. Endpoints: `GET /api/feed`, `GET /api/me/growth`, `POST /api/me/missions/claim`, `POST /api/me/checkin`, `POST /api/me/referral`, `GET /api/admin/cheat-flags`, `GET /api/admin/events`. `cashier-review` accepts `creditAmount`/`bonusAmount`, applies the deposit bonus + turnover atomically and rejects re-review of non-pending requests. `settle` applies per-game `maxWin` and pays the inviter on turnover completion. Isolated E2E: 79/79 checks.


## Wheel games (2026-12-27)

`src/lib/extendedCatalog.ts` gives the six wheel titles distinct engine modes (`wheel_fortune`, `wheel_diamond`, `plinko`, `keno`, `scratch`, `ladder`). `src/components/games/wheels/WheelRouter.tsx` is the lazy entry for `extended_game` views: wheel modes render their own screen, other modes still use `CatalogGamePlayer` (whose old `wheel` branch was deleted). Shared shell: `WheelKit.tsx` (`useWheelRound` — fair seed → game animation → capped payout → settle; `BetBar`, `ResultBanner`, `RulesSheet`). Math: `src/lib/wheelGames.ts` (weights solved to the admin target RTP; exact RTP/chances returned for display). `App.tsx` passes `targetRtp` and the per-game `maxWin` from `ops.gameConfigs[baseGameId]`.

Verification: `npx tsc --noEmit` clean, `npm run build` ok, `node --experimental-strip-types test/wheelMath.test.mjs` 35/35, `python3 test/wheel-browser.py` 44/44 (needs the dev server and `/usr/bin/chromium`), isolated E2E 81/81.
