export type GameId =
  | 'super_ace'
  | 'fortune_gems'
  | 'mahjong_ways'
  | 'money_coming'
  | 'boxing_king'
  | 'golden_empire'
  | 'blackjack'
  | 'roulette'
  | 'baccarat'
  | 'dragon_tiger'
  | 'fishing'
  | 'color_game'
  | 'mines'
  | 'crash'
  | 'limbo'
  | 'highlow';

export type GameCategory = 'all' | 'jili' | 'slots' | 'tables' | 'fishing' | 'arcade';
export type ViewTab =
  | 'lobby'
  | GameId
  | 'extended_game'
  | 'cashier'
  | 'leaderboard'
  | 'history'
  | 'fairness'
  | 'rewards'
  | 'trust'
  | 'app'
  | 'admin';
export type BetOutcome = 'win' | 'loss' | 'push';

export interface VipInfo {
  level: number;
  name: string;
  wagered: number;
  nextAt: number | null;
  nextName: string | null;
}

export interface DailyMission {
  id: string;
  title: string;
  target: number;
  progress: number;
  claimed: boolean;
  reward: number;
}

export interface GrowthData {
  enabled: { missions: boolean; checkin: boolean; referral: boolean };
  missions: DailyMission[];
  checkin: { claimedToday: boolean; streakDays: number; reward: number };
  referral: {
    code: string;
    referredBy: string;
    invited: number;
    qualified: number;
    earned: number;
    reward: number;
    requiresTurnover: boolean;
  };
  vip: VipInfo;
}

export interface LiveFeed {
  bigWins: Array<{ name: string; game: GameId; payout: number; bet: number; createdAtMs: number }>;
  topPlayers: Array<{ name: string; vip: VipInfo }>;
}

export interface AdminEvent {
  id: string;
  kind: 'signup' | 'deposit' | 'withdrawal';
  status?: string;
  title: string;
  detail: string;
  createdAtMs: number;
}

export interface CheatFlag {
  type: string;
  severity: 'high' | 'medium';
  title: string;
  detail: string;
  uids: string[];
}

export type CashierRequestType = 'deposit' | 'withdrawal';
export type CashierChannel =
  | 'virtual_wallet'
  | 'demo_bank'
  | 'demo_ewallet'
  | 'promo_500'
  | 'cash_handover';
export type CashierRequestStatus = 'pending' | 'approved' | 'rejected';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  balance: number;
  totalWagered: number;
  totalWon: number;
  biggestWin: number;
  gamesPlayed: number;
  gamesWon: number;
  lastFaucetMs: number;
  status?: 'active' | 'banned';
  /** Registration bonus still subject to turnover. */
  bonusBalance?: number;
  turnoverRequired?: number;
  turnoverDone?: number;
  turnoverRemaining?: number;
  lastSeenMs?: number;
  lastLoginMs?: number;
  createdAtMs?: number;
  vip?: VipInfo;
  referralCode?: string;
  referredBy?: string;
  streakDays?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LeaderboardEntry {
  userId: string;
  displayName: string;
  balance: number;
  biggestWin: number;
  gamesPlayed: number;
  isPublic: boolean;
  vip?: VipInfo;
  updatedAt?: unknown;
}

export interface BetRecord {
  id: string;
  ownerId: string;
  game: GameId;
  betAmount: number;
  payout: number;
  netChange: number;
  outcome: BetOutcome;
  summary: string;
  serverSeedHash: string;
  serverSeed: string;
  clientSeed: string;
  nonce: number;
  resultDetail: string;
  createdAtMs: number;
}

export interface CashierTransaction {
  id: string;
  ownerId: string;
  type:
    | 'welcome_bonus'
    | 'daily_faucet'
    | 'reload_bonus'
    | 'promo_match_bonus'
    | 'signup_bonus'
    | 'admin_credit'
    | 'admin_debit'
    | 'promo_code'
    | 'deposit'
    | 'deposit_bonus'
    | 'referral_reward'
    | 'mission_reward'
    | 'checkin_reward';
  amount: number;
  balanceAfter: number;
  note: string;
  createdAtMs: number;
}

export interface CashierRequest {
  id: string;
  ownerId: string;
  displayName: string;
  type: CashierRequestType;
  channel: CashierChannel;
  amount: number;
  bonusAmount: number;
  status: CashierRequestStatus;
  referenceCode: string;
  note: string;
  adminNote: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface GameEngineConfig {
  gameId: GameId;
  enabled: boolean;
  minBet: number;
  maxBet: number;
  /** Server-enforced maximum payout per round. 0 = unlimited. */
  maxWin?: number;
  rtpDisplay: number;
  updatedAtMs?: number;
}

export interface PlatformSettings {
  promo500Enabled: boolean;
  hourlyFaucetChips: number;
  targetRtp: number;
  maintenanceBanner: string;
  /** Master switch for player-initiated credits (faucet, reload, streak, missions, promo codes). Admin credit always works. */
  selfCreditEnabled: boolean;
  /** Chips granted when a new account's wallet is first created. 0 = start at zero. */
  welcomeChips: number;
  /** When false, first-time sign-ins are rejected. */
  signupsOpen: boolean;
  /** Registration promo: new accounts get a bonus that must be wagered N times before withdrawal. */
  signupBonusEnabled: boolean;
  signupBonusChips: number;
  signupTurnoverX: number;
  /** Deposit promo (applied only when the admin approves a real deposit). */
  depositBonusEnabled: boolean;
  depositBonusThreshold: number;
  depositBonusChips: number;
  depositBonusTurnoverX: number;
  referralEnabled: boolean;
  referralRewardChips: number;
  missionEnabled: boolean;
  missionRewardChips: number;
  checkinRewardChips: number;
  updatedAtMs?: number;
}

export interface AdminOverview {
  generatedAtMs: number;
  players: {
    total: number;
    online: number;
    banned: number;
    signups24h: number;
    signups7d: number;
    chipsOutstanding: number;
    lifetimeWagered: number;
  };
  bets24h: { count: number; wagered: number; paidOut: number; houseMargin: number };
  cashier: {
    pendingDeposits: number;
    pendingDepositsChips: number;
    pendingWithdrawals: number;
    pendingWithdrawalsChips: number;
  };
  community: { openTickets: number; chat24h: number; errors24h: number };
  recentSignups: Array<{
    uid: string;
    displayName: string;
    email: string;
    balance: number;
    status: 'active' | 'banned';
    createdAtMs: number;
    lastSeenMs: number;
  }>;
  settings: {
    selfCreditEnabled: boolean;
    welcomeChips: number;
    signupsOpen: boolean;
    promo500Enabled: boolean;
    signupBonusEnabled: boolean;
    signupBonusChips: number;
    signupTurnoverX: number;
    depositBonusEnabled?: boolean;
    depositBonusThreshold?: number;
    depositBonusChips?: number;
    depositBonusTurnoverX?: number;
    referralEnabled?: boolean;
    referralRewardChips?: number;
    missionEnabled?: boolean;
    missionRewardChips?: number;
    checkinRewardChips?: number;
  };
}

export interface AuditLog {
  id: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  target: string;
  detail: string;
  createdAtMs: number;
}

export interface RoundSettlementInput {
  game: GameId;
  betAmount: number;
  payout: number;
  outcome: BetOutcome;
  summary: string;
  serverSeedHash: string;
  serverSeed: string;
  clientSeed: string;
  nonce: number;
  resultDetail: string;
}

export const GAME_LABELS: Record<GameId, string> = {
  super_ace: 'Ace Cascade',
  fortune_gems: 'Triple Gems',
  money_coming: 'Coin Rush',
  boxing_king: 'Ring Champion',
  golden_empire: 'Golden Dynasty',
  mahjong_ways: 'Tile Fortune',
  mines: 'Mines',
  crash: 'Go Rush Crash',
  limbo: 'Limbo',
  color_game: 'Color Game',
  fishing: 'Ocean King',
  baccarat: 'Baccarat',
  dragon_tiger: 'Dragon Tiger',
  blackjack: 'Blackjack',
  roulette: 'Roulette',
  highlow: 'High-Low',
};

export const GAME_CATEGORIES: Record<GameId, Exclude<GameCategory, 'all' | 'jili'>> = {
  super_ace: 'slots',
  fortune_gems: 'slots',
  money_coming: 'slots',
  boxing_king: 'slots',
  golden_empire: 'slots',
  mahjong_ways: 'slots',
  blackjack: 'tables',
  roulette: 'tables',
  baccarat: 'tables',
  dragon_tiger: 'tables',
  fishing: 'fishing',
  color_game: 'arcade',
  mines: 'arcade',
  crash: 'arcade',
  limbo: 'arcade',
  highlow: 'arcade',
};

export const JILI_STYLE_GAMES = new Set<GameId>([
  'super_ace',
  'fortune_gems',
  'money_coming',
  'boxing_king',
  'golden_empire',
  'mines',
  'crash',
  'limbo',
  'color_game',
  'fishing',
]);

export function roundChips(value: number): number {
  return Math.round(value * 100) / 100;
}

export function formatChips(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return safe.toLocaleString('en-US', {
    minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

export function sanitizeString(str: string, maxLen: number): string {
  const cleaned = str.trim().replace(/\s+/g, ' ');
  return (cleaned || '-').slice(0, maxLen);
}
