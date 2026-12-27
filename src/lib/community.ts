import { Lang } from './i18n';

export interface PromoCodeDef {
  code: string;
  amount: number;
  label: string;
  active: boolean;
}

export interface SupportTicket {
  id: string;
  displayName: string;
  subject: string;
  message: string;
  status: 'open' | 'resolved';
  createdAtMs: number;
}

export interface ChatMessage {
  id: string;
  author: string;
  frameColor: string;
  text: string;
  createdAtMs: number;
}

export interface PlayerPrefs {
  lang: Lang;
  frameColor: string;
  turboDefault: boolean;
  browserAlerts: boolean;
}

export const AVATAR_FRAMES = [
  { id: 'gold', label: 'Antique Gold', color: '#C9A25B' },
  { id: 'emerald', label: 'Emerald', color: '#6EE7B7' },
  { id: 'crimson', label: 'Crimson', color: '#FCA5A5' },
  { id: 'sapphire', label: 'Sapphire', color: '#7DD3FC' },
  { id: 'amethyst', label: 'Amethyst', color: '#C4B5FD' },
];

const KEYS = {
  promoCodes: 'rvision_promo_codes_v1',
  redeemedCodes: 'rvision_redeemed_codes_v1',
  tickets: 'rvision_support_tickets_v1',
  favorites: 'rvision_favorites_v1',
  prefs: 'rvision_player_prefs_v1',
  chat: 'rvision_lobby_chat_v1',
  missions: 'rvision_claimed_missions_v1',
};

export const DEFAULT_PROMO_CODES: PromoCodeDef[] = [
  { code: 'RVISION500', amount: 500, label: 'Rvision Welcome Code', active: true },
  { code: 'WELCOME250', amount: 250, label: 'Starter Bonus Chips', active: true },
  { code: 'BONUS1000', amount: 1000, label: 'Special Launch Gift', active: true },
];

const BLOCKED_WORDS = ['scam', 'hack', 'password', 'otp', 'pin'];

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw) return JSON.parse(raw) as T;
  } catch {
    // ignore storage errors
  }
  return fallback;
}

function writeJson<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage errors
  }
}

export function loadPromoCodes(): PromoCodeDef[] {
  const saved = readJson<PromoCodeDef[] | null>(KEYS.promoCodes, null);
  return saved && saved.length > 0 ? saved : DEFAULT_PROMO_CODES;
}

export function savePromoCodes(codes: PromoCodeDef[]): void {
  writeJson(KEYS.promoCodes, codes);
}

export function getRedeemedCodes(): string[] {
  return readJson<string[]>(KEYS.redeemedCodes, []);
}

export function markCodeRedeemed(code: string): string[] {
  const norm = code.trim().toUpperCase();
  const prev = getRedeemedCodes();
  const next = prev.includes(norm) ? prev : [...prev, norm];
  writeJson(KEYS.redeemedCodes, next);
  return next;
}

export function loadTickets(): SupportTicket[] {
  return readJson<SupportTicket[]>(KEYS.tickets, []);
}

export function addTicket(displayName: string, subject: string, message: string): SupportTicket {
  const ticket: SupportTicket = {
    id: `tkt_${Date.now()}`,
    displayName: displayName.trim().slice(0, 40) || 'Guest',
    subject: subject.trim().slice(0, 60) || 'General Inquiry',
    message: message.trim().slice(0, 300),
    status: 'open',
    createdAtMs: Date.now(),
  };
  const next = [ticket, ...loadTickets()].slice(0, 50);
  writeJson(KEYS.tickets, next);
  return ticket;
}

export function resolveTicket(id: string): SupportTicket[] {
  const next = loadTickets().map((t) =>
    t.id === id ? { ...t, status: 'resolved' as const } : t
  );
  writeJson(KEYS.tickets, next);
  return next;
}

export function loadFavorites(): string[] {
  return readJson<string[]>(KEYS.favorites, []);
}

export function toggleFavorite(key: string): string[] {
  const prev = loadFavorites();
  const next = prev.includes(key) ? prev.filter((k) => k !== key) : [key, ...prev];
  writeJson(KEYS.favorites, next);
  return next;
}

export function loadPlayerPrefs(): PlayerPrefs {
  return readJson<PlayerPrefs>(KEYS.prefs, {
    lang: 'en',
    frameColor: '#C9A25B',
    turboDefault: false,
    browserAlerts: false,
  });
}

export function savePlayerPrefs(prefs: PlayerPrefs): void {
  writeJson(KEYS.prefs, prefs);
}

export function loadChatMessages(): ChatMessage[] {
  const saved = readJson<ChatMessage[] | null>(KEYS.chat, null);
  if (saved && saved.length > 0) return saved;
  return [
    {
      id: 'welcome_1',
      author: 'Rvision Host',
      frameColor: '#C9A25B',
      text: 'Welcome to the Rvision Casino lounge! Try RVISION500 in Promo Codes for bonus virtual chips.',
      createdAtMs: Date.now() - 180000,
    },
  ];
}

export function addChatMessage(author: string, frameColor: string, rawText: string): ChatMessage | null {
  const clean = rawText.trim().slice(0, 180);
  if (!clean) return null;
  const lower = clean.toLowerCase();
  if (BLOCKED_WORDS.some((w) => lower.includes(w))) {
    return null;
  }
  const msg: ChatMessage = {
    id: `msg_${Date.now()}`,
    author: author.trim().slice(0, 30) || 'Player',
    frameColor: frameColor || '#C9A25B',
    text: clean,
    createdAtMs: Date.now(),
  };
  const next = [...loadChatMessages(), msg].slice(-40);
  writeJson(KEYS.chat, next);
  return msg;
}

export function loadClaimedMissions(): string[] {
  return readJson<string[]>(KEYS.missions, []);
}

export function markMissionClaimed(id: string): string[] {
  const prev = loadClaimedMissions();
  const next = prev.includes(id) ? prev : [...prev, id];
  writeJson(KEYS.missions, next);
  return next;
}

export function sendBrowserAlert(title: string, body: string): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission === 'granted') {
    try {
      new Notification(title, { body, icon: '/pwa-192x192.png' });
    } catch {
      // ignore sandboxed notification errors
    }
  }
}
