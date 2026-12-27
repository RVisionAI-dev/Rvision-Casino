# Rvision Casino — Requirements

## Product (unchanged from source)
Virtual play-money casino ("Rvision Casino — Grand Virtual Casino"): 16 built-in games (Super Ace/Ace Cascade, Fortune Gems, Money Coming, Boxing King, Golden Empire, Mahjong Ways, Blackjack, Roulette, Baccarat, Dragon Tiger, Fishing/Ocean King, Color Game, Mines, Crash, Limbo, High-Low) plus an extended catalog player (136-game catalog framing). Lobby, cashier (simulated deposit/withdrawal requests), rewards/VIP, leaderboard, history, provably-fair verification, trust center, mobile app view, admin dashboard. Installable PWA. EN/TL i18n. All chips are virtual with zero monetary value.

## Migration requirements (user-selected option 2)
1. Replace Firebase Auth/Firestore with Manus-managed login + MySQL database. Keep all games/UI/design unchanged.
2. Guest play remains fully local (localStorage) with no account — exactly as before.
3. Signed-in players get cloud wallet sync: profile, bets, transactions, leaderboard, cashier requests, promo redemptions, prefs/favorites/missions, support tickets, lounge chat, error logs.
4. Admin preserved: `roles_admin` grant ⇒ admin dashboard (user balances, cashier review with balance settlement, game configs, platform settings, promo codes, tickets, chat moderation, error logs, audit trail). Roles are granted by stable Manus `openId` only — never by email. First-admin setup: the project owner account (`VNmfrxq3VFDjLFkkkNJoQJ`) was granted at migration time; additional admins can be bootstrapped via the `ADMIN_BOOTSTRAP_OPENIDS` env var (comma-separated openIds) or inserted into `roles_admin` directly.
5. Promo redemption remains atomic server-side (active code, exact amount, once per user) inside a DB transaction.
6. Cashier review approval settles balances transactionally (deposit: +amount+bonus; withdrawal: −amount, floored at 0) with audit log.
7. Round settlement and faucet/reload/promo bonuses persist transactionally server-side with leaderboard sync. Settlement enforces server-side balance sufficiency, valid game IDs, and payout/outcome consistency; hourly faucet and low-balance reload eligibility are enforced server-side. The former client-authoritative `claim-custom-bonus` / `promo-credit` money endpoints were removed; daily-streak and legacy promo credits are local display updates that reconcile from the server on next bootstrap/settle.

## Explicit non-carryover (tell user at handoff)
- Firebase email/password + username/mobile synthetic accounts and their passwords/sessions do **not** carry over. Players sign in via Manus login (providers per project settings).
- Firestore data does **not** carry over (no export attached). Fresh database; welcome bankroll 10,000 chips on first sign-in, as before.
- FCM push tokens/analytics removed; browser notifications + local error logs retained.

## Verification (isolated, 2026-12-26)
- `manus-webdev-test run --server "node server/index.mjs" --with-auth --setup "node test/seed.mjs" -- node test/e2e.mjs` → 24/24 checks pass (health, auth gating, bootstrap + welcome bankroll, settle win/loss + rejections, promo redeem/double-redeem, removed endpoints 404, faucet cooldown 429, cashier, chat, prefs, leaderboard, admin allow/deny, SPA + routes manifest). Tests run against an isolated DB; no live rows were mutated by the test suite.
- `npx tsc --noEmit` clean; `npm run build` succeeds (PWA precache 41 entries).

## Platform constraints
- Flexible template, `features.server=true`, `features.database=true` (declared at init). Port 3000.
- Session cookie must be `webdev_app_session`, `SameSite=None; Secure` for cross-site Preview iframe.
- Shared dev/prod database: migrations must be additive/idempotent; never drop tables without user approval.
- Publish via container deploy (`Dockerfile` + `deploy.healthPath`); first publish defaults private (`owner`) — public visibility needed for non-Manus providers and for public play.

## Admin credit & control (follow-up, 2026-12-26)
- New accounts (and guests) start at **0 chips**; `welcomeChips` default 0 (admin-editable).
- **Admin-only credit**: `selfCreditEnabled` default off — hourly refill, low-balance reload, 500+500 match, daily streak, mission rewards and promo-code redemption are all disabled for players, enforced server-side (403 / `ok:false`). Admins credit players from Admin → Monitor & Control or Players (adjust/credit), which writes an `admin_credit`/`admin_debit` ledger row + audit log.
- Cashier stays as the player request channel: players request a deposit, admin approves → credited. Deposit bonuses are only applied when self-credit is on and the promo is live (client-supplied bonus is ignored).
- **Registration promo**: new accounts start at 0 and receive a 500-chip registration bonus on first sign-in, which must be wagered **45x (22,500 chips) turnover** before any withdrawal unlocks. Admin-configurable (on/off, chips, multiplier) in Admin → Settings; the Cashier shows live turnover progress and blocks withdrawals server-side.
- **Sign-up gate**: `signupsOpen` — when off, first-time Manus sign-ins are rejected with a clear message.
- **Monitoring & control** (Admin → Monitor & Control): online now (5 min), sign-ups 24h/7d, totals, chips in wallets, bets/wagered/paid/house margin 24h, pending deposits/cash-outs, open tickets, errors/chat 24h, recent accounts with Credit and Suspend/Reinstate; auto-refresh 15s.
- **Suspension**: admins can suspend/reinstate players (not self, not other admins); suspended accounts get 403 on all player APIs.
- Presence: `last_seen_ms` (60s throttle) and `last_login_ms` (30 min gap) recorded server-side.
- ~~Early-player rule~~ **Removed 2026-12-27**: the hidden rule that forced the first 20 registered accounts to lose every bet was deleted from `/api/me/settle`. It made players see wins that were never paid and contradicted the "provably fair" messaging. Settle now always records `win/push/loss` from the amounts actually settled.

## Growth & operations addendum (Dec 2026)

- **Deposit promo (deposit-only)**: approving a deposit of at least the threshold (default 500) credits the deposit plus a bonus (default 500) that must be wagered 20x before withdrawal. Not applied on sign-up. Admin can override the credited amount and the bonus per request in Admin → Cashier.
- **Admin alerts**: Admin → Notifications streams every sign-up, deposit and withdrawal request; "Browser alerts" turns on desktop notifications (polls every 15s).
- **VIP levels**: Bronze/Silver/Gold/Platinum/Diamond from lifetime wagered (5k/25k/100k/500k). Shown on Lobby and Leaderboard.
- **Daily missions & check-in streak**: Play 10 rounds / Wager 2,000 / Win 3 rounds per Manila day; one check-in per day with streak. Respect the self-credit switch; rewards configurable.
- **Referral program**: every account has an `RVxxxxxx` code. The inviter is paid (default 200) only after the invitee finishes their turnover.
- **Live activity feed**: recent wins of 200+ chips shown on the Lobby.
- **Per-game max win**: server-enforced payout cap per game (0 = unlimited).
- **Anti-fraud flags**: shared e-wallet across accounts, 100+ bets/hour, withdrawals from accounts younger than 24h.

## Audio & premium game presentation (2026-12-27)
- Background music loops ship in `public/audio/` (slots, tables, arcade, fishing) and crossfade per game category; music starts after the first tap/click/key press (browser autoplay rule) and ducks under big-win stingers. The header mute button controls all audio.
- Every game (all 16 core games + extended catalog games) has synthesized sound effects: chips, cards, reels, coins, combos/cascades, scatters, free-spin triggers, big/mega wins, cashouts, and tiered results (for example Baccarat tie pays trigger mega-win audio; Color Game triple match triggers mega-win audio). All 17 game components use the shared audio engine.
- Every game is wrapped in the shared `PremiumGameFrame`: themed artwork backdrop per game (reusing the existing lobby art set), marquee light strip, gold logo-style header with category chip, 18+ badge, "Virtual Chips" badge, and a responsible-play strip. The site footer also carries 18+, virtual-chips, responsible-play, and provably-fair verifiability messaging. No fake regulator/license numbers are claimed; licensed-style presentation only.
- Generated SuperAce-specific artwork remained a placeholder (2,387-byte HTML) at verification time, so the existing premium SuperAce lobby artwork is used instead; placeholders are never referenced as final art.
- Custom subdomain: `casino.aquarvisionai.com` DNS CNAME to `cname.manus.space` (proxied) was created in Cloudflare on zone `aquarvisionai.com` because `rvisionhub.website` is at its 200-record quota. Platform status at last check: no domains attached yet — the owner must add `casino.aquarvisionai.com` in Dashboard Settings > Domains and publish for it to serve.
- The forced-loss rule was removed on 2026-12-27. Remaining integrity caveats: (1) round outcomes are still generated client-side and reported to the server, so a modified client can claim wins; (2) the Cashier collects GCash/Bank payments with admin manual crediting while the site says "virtual chips only" — get a legal/regulatory review before taking real money in any jurisdiction.

## Themed symbols, effects and casino spin pacing (2026-12-27)
- Extended catalog slot games no longer share one plain A/K/Q symbol set. `src/lib/gameThemes.ts` maps each title to a matched symbol set and arena effect: Zeus/Olympus gets thunderbolt/crown/trident/gem tiles with a lightning flash and thunder sound on line hits; Chinese New Year/Caishen/Mahjong gets dragon/lantern/red-packet/coin tiles with a lantern-glow effect; candy/sweet games get candy tiles with confetti; DJ/party games get headphones/records with fireworks; Egypt, Aztec, dragon, jungle, ocean, lucky-cat, boxing and classic-fortune themes follow the same pattern. Tiles are gradient faces with glyph + label (`src/components/ThemedSlot.tsx`), and winning middle-row symbols glow while others dim. Payout/RTP logic is unchanged — presentation only.
- Spin pacing now mirrors real casinos everywhere: catalog slots blur-spin all reels for ~0.9s then stop left-to-right every ~320ms with reel-stop sounds (~2.6s total; turbo compresses to ~1/3). The six core slot games (SuperAce, FortuneGems/Triple Gems, MoneyComing/Coin Rush, BoxingKing/Ring Champion, GoldenEmpire/Golden Dynasty, MahjongWays/Tile Fortune) had their drop delays raised from 120–340ms to ~1.3–1.4s (turbo ~450ms) with cascade beats lengthened, and their grids blur while spinning via `animate-reel-blur`. Turbo toggles remain available on every slot game.

## All-games illustrated presentation (2026-12-27, nustargame-inspired layout only)
- Reference inspected: nustargame.com/games generic structure only (promo/category tabs, artwork-led tiles with provider badge + favourite, bottom nav). No artwork, logos, or copy reproduced; Rvision keeps its own art/branding.
- Table cards (`PlayingCardView`): premium illustrated faces — SVG court King/Queen/Jack, gold-trim Ace emblem, large suit pips, patterned Rvision backs — used by Baccarat, Blackjack, Dragon Tiger and other card tables. Mechanics unchanged.
- New shared library `src/components/ThemedSymbols.tsx` (original inline SVG): Boxing King (glove, belt, bell, crown, shield wild, bonus star), Golden Empire (idol, mask, jaguar, vase, sun wild), Mahjong Ways (bamboo sticks, dot coin, Wan/Dragon/Zhong/Bai/East carved tiles, gold ingot wild, Hu scatter), SuperAce (illustrated spade/club/heart/diamond pips replacing plain glyphs), Mines (gold star / naval mine / gem tiles replacing Lucide icons). Fortune Gems already had illustrated gems; Money Coming already had illustrated coin tiles.
- Lobby tiles: provider badge bottom-left on every tile + HOT ribbon on featured games, matching the reference tile anatomy while keeping Rvision artwork.
- Verified: `npx tsc --noEmit` clean, `npm run build` succeeds.

## Extended lobby tiles fixed (2026-12-27 follow-up)
- Extended catalog lobby tiles previously showed generic symbol pairs (SUN MASK / TIGER LION / AK / 7 BAR text) mismatched to titles. Tiles now render from each game's matched theme (`themeForTitle`): big title emblem (⚡ Zeus/Olympus, 🐲 CNY/dragon, 🍬 candy, 🦁 jungle/buffalo, 🥊 boxing, 🎧 party/DJ, 🦈 ocean, etc.) plus three themed symbol chips, game title and max multiplier, over the themed backdrop. Theme priority refined so Charge Buffalo/Tiger titles use jungle, Roma X/Medusa/Ace titles use Zeus arena, Hyper Burst uses candy. In-game reels already used these themes; lobby now matches.

## Wheel games rebuilt (2026-12-27)

The six extended-catalog wheel games (Plinko Brass, Keno Gold, Scratch Rvision, Wheel of Fortune, Diamond Rush, Multiplier Ladder) previously shared the generic `CatalogGamePlayer` wheel: a number appeared, no wheel was drawn, and the payout was `bet × segment × (RTP/0.96)`, so a visible ×5 could pay less than 5× the bet.

Each one now has its own screen, rules and animation (`src/components/games/wheels/`):

| Game | Screen | Result shown | Payout |
|---|---|---|---|
| Wheel of Fortune | Ornate red/gold 16-segment wheel, pointer, rim lights, last-spins strip | Segment under the pointer | bet × printed segment value (×0.5, ×1, ×1.5, ×2, ×3, ×5, ×10, ×25) |
| Diamond Rush | Icy gem wheel, gem pouch of last 6 finds | Gem under the pointer | Sapphire ×1 … Giant Diamond ×25, Quartz ×0.5, Rock ×0 |
| Plinko Brass | 12-row peg board, ball bounces into 1 of 13 brass buckets | Bucket the ball lands in | bet × bucket value (centre ×0.5 … edges ×25) |
| Keno Gold | 80-number grid, spots 1–10, 20 balls revealed one by one | Your hits | Printed paytable per spot count (exact hypergeometric odds) |
| Scratch Rvision | 9-cell card with a real touch/mouse scratch-off foil and Reveal all | Prize symbols showing 3+ times | Sum of the matched prizes' multipliers |
| Multiplier Ladder | 10-rung ladder, climber hops rung by rung and falls when it breaks | Rung where the climber stops | bet × rung multiplier (×0.5 … ×25) |

Honesty rules now enforced in `src/lib/wheelGames.ts` (single source of truth for odds, result and payout):

1. The SHA-256 seeded RNG picks the visible outcome first; the animation always lands on it.
2. Payout = bet × the multiplier printed on the visible outcome. No hidden scaling.
3. Per-game max win (Admin → Games) caps the shown win and the paid win the same way, and the banner says when it applied.
4. Odds are solved to the admin target RTP (segment/bucket weights, ladder step probability, keno paytable factor, scratch blank weight) and the **actual** resulting RTP, each outcome's probability and "1 in N" are printed in the in-game **Rules & odds** sheet.
5. Scratch cards are settled when bought (result revealed only after scratching) so a losing card cannot be abandoned unpaid.

Mobile: thumb-sized bet chips with −/+ controls, a sticky bottom bar with a large play button and safe-area padding, wheel/board sized to the viewport, rules in a bottom sheet. Checked at 360×740, 390×844, 768×1024 and 1280×900 with zero horizontal overflow.

Tests: `test/wheelMath.test.mjs` (35 checks, 400k-spin simulations per engine: frequencies vs printed odds, payout = bet × visible multiplier, RTP) and `test/wheel-browser.py` (Playwright, iPhone viewport, touch: plays every wheel game, checks banner math `bet × mult = paid`, balance change, no overflow, rules sheet, screenshots in `test/screens/`).
