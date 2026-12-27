# Rvision audio + design notes (2026-12-27)

## Subdomain (DONE in Cloudflare, attach in Dashboard)
- Created: casino.aquarvisionai.com CNAME -> cname.manus.space, proxied, zone aquarvisionai.com (b49c4d25abcd241c678a8fdad1e1ebcf), record id baab7bf5d7e091fe47392618019d54aa.
- rvisionhub.website is FULL (200 records, quota exceeded) — do not use it for new subdomains unless old records are deleted.
- To finish: Dashboard > this project > Site settings / Domains > Add custom domain casino.aquarvisionai.com, then Publish. DNS already points correctly.
- Project infra/domains GET returned: domains [], cnameTarget cname.manus.space, A 104.18.26.246 / 104.18.27.246.

## Music generated (in public/audio/)
- slots-loop.mp3 66s, tables-loop.mp3 63.7s, arcade-loop.mp3 63s, fishing-loop.mp3 60.9s (~193kbps, ~1.5MB each)

## Sound engine (src/lib/sound.ts rewritten)
- Music loops crossfaded per AmbienceMode, ducked under big stingers; unlock() on first gesture.
- New SFX: coins(), bigWin(), megaWin(), combo(level), scatter(count), freeSpins(), splash(), explosion(), cashout(), push(), button(). jackpot() now = megaWin().
- Wired into: SuperAce, MahjongWays, GoldenEmpire, BoxingKing, FortuneGems, MoneyComing, CatalogGamePlayer, Fishing, Mines, Crash, HighLow, Blackjack, DragonTiger, Limbo, Roulette. (Baccarat + ColorGame still basic win/loss — upgrade if time.)

## SuperAce artwork generating (Managed Storage, NOT local files)
- bg: /manus-storage/public/async-images/VtGcQ0KrP3BpGWzkg4TnPC/image-1.webp
- logo: /manus-storage/public/async-images/VtGcQ0KrP3BpGWzkg4TnPC/image-2.webp
- cards strip: /manus-storage/public/async-images/VtGcQ0KrP3BpGWzkg4TnPC/image-3.webp
- At last check these served 2387 bytes = generating placeholder. Verify real size before referencing; download via storage flow if needed. Do NOT reference placeholders as final.

## All-games design plan
- Reuse existing lobby art in src/assets/images/ (hall_super_ace, hall_golden_empire, hall_boxing_ring, hall_mahjong_ways, hall_dragon_tiger, hall_fishing_ocean, hall_mines_crash, hall_color_game, card_game_slots, card_game_blackjack, card_game_roulette, hall_candy_sugar, hall_olympus_lightning, hall_fortune_vault, hall_dj_party) as per-game cabinet backgrounds via a shared GameCabinet/GameHeader component. Do NOT generate 16 new images (slow + placeholder risk).
- SuperAce: replace flat brown cabinet with gold/emerald premium cabinet, logo emblem header, richer card frames + win glow effects. Keep all game logic untouched.
- Licensed look: 18+ badge, responsible play + virtual chips disclaimer in footer (honest: do NOT fake a PAGCOR license number), RTP/fairness links already exist.
- Responsive: ensure grids/controls stack on mobile (many games already max-w centered).
