import { api } from './api';
import {
  ChatMessage,
  DEFAULT_PROMO_CODES,
  PlayerPrefs,
  PromoCodeDef,
  SupportTicket,
  addChatMessage as addLocalChatMessage,
  addTicket as addLocalTicket,
  getRedeemedCodes as getLocalRedeemed,
  loadChatMessages as loadLocalChat,
  loadClaimedMissions as loadLocalMissions,
  loadFavorites as loadLocalFavorites,
  loadPlayerPrefs as loadLocalPrefs,
  loadPromoCodes as loadLocalPromoCodes,
  loadTickets as loadLocalTickets,
  markCodeRedeemed as markLocalCodeRedeemed,
  resolveTicket as resolveLocalTicket,
  savePlayerPrefs as saveLocalPrefs,
  savePromoCodes as saveLocalPromoCodes,
} from './community';
import { UserProfile, roundChips, sanitizeString } from '../types/casino';

export interface ClientErrorLogItem {
  id: string;
  source: string;
  message: string;
  path: string;
  createdAtMs: number;
}

const BLOCKED_WORDS = ['scam', 'hack', 'password', 'otp', 'pin'];

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`.replace(
    /[^a-zA-Z0-9_\-]/g,
    ''
  );
}

function normalizeCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9_\-]/g, '').slice(0, 24);
}

// ── Promo Codes (shared API + localStorage fallback) ─────────────────────────
export async function fetchPromoCodes(): Promise<PromoCodeDef[]> {
  try {
    const list = await api.get<PromoCodeDef[]>('/api/promo-codes');
    if (!list || list.length === 0) return loadLocalPromoCodes();
    saveLocalPromoCodes(list);
    return list;
  } catch {
    return loadLocalPromoCodes();
  }
}

export async function upsertPromoCode(def: PromoCodeDef, isAdmin: boolean): Promise<PromoCodeDef> {
  const clean: PromoCodeDef = {
    code: normalizeCode(def.code),
    amount: Math.max(1, Math.min(10000, Math.round(Number(def.amount) || 0))),
    label: sanitizeString(def.label || 'Custom Bonus Code', 60) || 'Custom Bonus Code',
    active: Boolean(def.active),
  };
  const nextLocal = [clean, ...loadLocalPromoCodes().filter((c) => c.code !== clean.code)];
  saveLocalPromoCodes(nextLocal);
  if (isAdmin && clean.code.length >= 3) {
    try {
      await api.post('/api/admin/promo-codes', clean);
    } catch {
      // local copy remains saved; admin can retry
    }
  }
  return clean;
}

export async function toggleCloudPromoCode(code: string, active: boolean, isAdmin: boolean): Promise<void> {
  const norm = normalizeCode(code);
  const nextLocal = loadLocalPromoCodes().map((c) => (c.code === norm ? { ...c, active } : c));
  saveLocalPromoCodes(nextLocal);
  if (isAdmin && norm) {
    try {
      await api.put(`/api/admin/promo-codes/${encodeURIComponent(norm)}`, { active });
    } catch {
      // ignore transient failures
    }
  }
}

export async function deleteCloudPromoCode(code: string, isAdmin: boolean): Promise<void> {
  const norm = normalizeCode(code);
  const nextLocal = loadLocalPromoCodes().filter((c) => c.code !== norm);
  saveLocalPromoCodes(nextLocal);
  if (isAdmin && norm) {
    try {
      await api.del(`/api/admin/promo-codes/${encodeURIComponent(norm)}`);
    } catch {
      // ignore transient failures
    }
  }
}

export async function seedDefaultPromoCodesCloud(isAdmin: boolean): Promise<PromoCodeDef[]> {
  if (!isAdmin) return loadLocalPromoCodes();
  try {
    const list = await api.post<PromoCodeDef[]>('/api/admin/promo-codes/seed', {});
    saveLocalPromoCodes(list.length ? list : DEFAULT_PROMO_CODES);
    return list.length ? list : DEFAULT_PROMO_CODES;
  } catch {
    saveLocalPromoCodes(DEFAULT_PROMO_CODES);
    return DEFAULT_PROMO_CODES;
  }
}

export async function fetchRedeemedCodes(uid?: string | null): Promise<string[]> {
  if (!uid) return getLocalRedeemed();
  try {
    return await api.get<string[]>('/api/me/promo-redemptions');
  } catch {
    return getLocalRedeemed();
  }
}

/**
 * Atomic promo redemption (server transaction): verifies the code exists, is
 * active, credits the exact amount once per user, and appends a ledger entry.
 */
export async function redeemPromoCodeAtomic(params: {
  uid?: string | null;
  profile: UserProfile;
  code: string;
}): Promise<{ ok: boolean; amount: number; label: string; error?: string; newBalance?: number }> {
  const norm = normalizeCode(params.code);
  if (norm.length < 3) {
    return { ok: false, amount: 0, label: '', error: 'Please enter a valid promo code.' };
  }

  if (!params.uid) {
    const localCodes = loadLocalPromoCodes();
    const match = localCodes.find((c) => c.code === norm && c.active);
    if (!match) return { ok: false, amount: 0, label: '', error: 'Code not found or inactive.' };
    if (getLocalRedeemed().includes(norm)) {
      return { ok: false, amount: 0, label: '', error: 'You already redeemed this code.' };
    }
    markLocalCodeRedeemed(norm);
    return { ok: true, amount: match.amount, label: match.label };
  }

  try {
    const res = await api.post<{
      ok: boolean;
      amount: number;
      label: string;
      error?: string;
      newBalance?: number;
    }>('/api/me/promo-redeem', { code: norm });
    if (!res.ok) {
      return { ok: false, amount: 0, label: '', error: res.error || 'Code cannot be redeemed right now.' };
    }
    markLocalCodeRedeemed(norm);
    return { ok: true, amount: res.amount, label: res.label, newBalance: res.newBalance };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('already redeemed')) {
      return { ok: false, amount: 0, label: '', error: 'You already redeemed this code.' };
    }
    return { ok: false, amount: 0, label: '', error: 'Unable to verify promo code. Please try again.' };
  }
}

// ── Support Tickets ──────────────────────────────────────────────────────────
export async function submitSupportTicket(
  uid: string | null | undefined,
  displayName: string,
  subject: string,
  message: string
): Promise<SupportTicket> {
  const cleanName = sanitizeString(displayName || 'Guest', 60) || 'Guest';
  const cleanSubject = sanitizeString(subject || 'General Inquiry', 60) || 'General Inquiry';
  const cleanMsg = sanitizeString(message, 300);

  if (!uid) {
    return addLocalTicket(cleanName, cleanSubject, cleanMsg);
  }

  try {
    return await api.post<SupportTicket>('/api/me/support-tickets', {
      displayName: cleanName,
      subject: cleanSubject,
      message: cleanMsg,
    });
  } catch {
    return addLocalTicket(cleanName, cleanSubject, cleanMsg);
  }
}

export async function fetchSupportTickets(
  uid: string | null | undefined,
  isAdmin: boolean
): Promise<SupportTicket[]> {
  if (!uid) return loadLocalTickets();
  try {
    return await api.get<SupportTicket[]>(
      isAdmin ? '/api/admin/support-tickets' : '/api/me/support-tickets'
    );
  } catch {
    return loadLocalTickets();
  }
}

export async function resolveCloudTicket(id: string, isAdmin: boolean): Promise<void> {
  if (!isAdmin) {
    resolveLocalTicket(id);
    return;
  }
  try {
    await api.post('/api/admin/support-tickets/resolve', { id });
  } catch {
    // ignore transient failures
  }
}

// ── Shared Lounge Chat (poll-backed; local fallback) ─────────────────────────
export function subscribeLoungeChat(
  onMessages: (msgs: ChatMessage[]) => void
): () => void {
  let stopped = false;
  let timer: number | null = null;

  const poll = async () => {
    if (stopped) return;
    try {
      const list = await api.get<ChatMessage[]>('/api/chat');
      if (stopped) return;
      onMessages(list && list.length > 0 ? list : loadLocalChat());
    } catch {
      if (!stopped) onMessages(loadLocalChat());
    }
    if (!stopped) {
      timer = window.setTimeout(poll, 5000);
    }
  };
  void poll();

  return () => {
    stopped = true;
    if (timer !== null) window.clearTimeout(timer);
  };
}

export async function postLoungeMessage(
  uid: string | null | undefined,
  author: string,
  frameColor: string,
  rawText: string
): Promise<{ ok: boolean; error?: string }> {
  const clean = rawText.trim().slice(0, 180);
  if (!clean) return { ok: false, error: 'Message is empty.' };
  const lower = clean.toLowerCase();
  if (BLOCKED_WORDS.some((w) => lower.includes(w))) {
    return { ok: false, error: 'Message blocked by chat safety filter.' };
  }

  const safeColor = /^#[0-9a-fA-F]{3,8}$/.test(frameColor) ? frameColor : '#C9A25B';
  const safeAuthor = sanitizeString(author || 'Player', 40) || 'Player';

  if (!uid) {
    const added = addLocalChatMessage(safeAuthor, safeColor, clean);
    return added ? { ok: true } : { ok: false, error: 'Message blocked by chat safety filter.' };
  }

  try {
    await api.post('/api/me/chat', { author: safeAuthor, frameColor: safeColor, text: clean });
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('blocked')) {
      return { ok: false, error: 'Message blocked by chat safety filter.' };
    }
    return { ok: false, error: 'Could not send message. Please try again.' };
  }
}

export async function deleteLoungeMessage(id: string, isAdmin: boolean): Promise<void> {
  if (!isAdmin) return;
  try {
    await api.del(`/api/admin/chat/${encodeURIComponent(id)}`);
  } catch {
    // ignore transient failures
  }
}

// ── Player Prefs, Favorites & Missions ───────────────────────────────────────
export interface SyncedPlayerPrefs extends PlayerPrefs {
  fcmToken: string;
  favorites: string[];
  claimedMissions: string[];
}

export async function loadCloudPlayerPrefs(uid?: string | null): Promise<SyncedPlayerPrefs> {
  const local: SyncedPlayerPrefs = {
    ...loadLocalPrefs(),
    fcmToken: '',
    favorites: loadLocalFavorites(),
    claimedMissions: loadLocalMissions(),
  };
  if (!uid) return local;
  try {
    const d = await api.get<SyncedPlayerPrefs | null>('/api/me/prefs');
    if (!d) return local;
    const merged: SyncedPlayerPrefs = {
      lang: d.lang === 'tl' ? 'tl' : 'en',
      frameColor:
        typeof d.frameColor === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(d.frameColor)
          ? d.frameColor
          : '#C9A25B',
      turboDefault: Boolean(d.turboDefault),
      browserAlerts: Boolean(d.browserAlerts),
      fcmToken: typeof d.fcmToken === 'string' ? d.fcmToken.slice(0, 256) : '',
      favorites: Array.isArray(d.favorites)
        ? d.favorites.filter((x): x is string => typeof x === 'string').slice(0, 100)
        : local.favorites,
      claimedMissions: Array.isArray(d.claimedMissions)
        ? d.claimedMissions.filter((x): x is string => typeof x === 'string').slice(0, 32)
        : local.claimedMissions,
    };
    saveLocalPrefs({
      lang: merged.lang,
      frameColor: merged.frameColor,
      turboDefault: merged.turboDefault,
      browserAlerts: merged.browserAlerts,
    });
    return merged;
  } catch {
    return local;
  }
}

export async function saveCloudPlayerPrefs(
  uid: string | null | undefined,
  prefs: SyncedPlayerPrefs
): Promise<void> {
  saveLocalPrefs({
    lang: prefs.lang,
    frameColor: prefs.frameColor,
    turboDefault: prefs.turboDefault,
    browserAlerts: prefs.browserAlerts,
  });
  if (!uid) return;
  try {
    await api.put('/api/me/prefs', {
      lang: prefs.lang === 'tl' ? 'tl' : 'en',
      frameColor: /^#[0-9a-fA-F]{3,8}$/.test(prefs.frameColor) ? prefs.frameColor : '#C9A25B',
      turboDefault: Boolean(prefs.turboDefault),
      browserAlerts: Boolean(prefs.browserAlerts),
      fcmToken: String(prefs.fcmToken || '').slice(0, 256),
      favorites: prefs.favorites.slice(0, 100).map((f) => String(f).slice(0, 80)),
      claimedMissions: prefs.claimedMissions.slice(0, 32).map((m) => String(m).slice(0, 48)),
    });
  } catch {
    // ignore transient write failures; local prefs remain saved
  }
}

// ── Admin Error Logs ─────────────────────────────────────────────────────────
export async function fetchErrorLogs(isAdmin: boolean): Promise<ClientErrorLogItem[]> {
  if (!isAdmin) return [];
  try {
    return await api.get<ClientErrorLogItem[]>('/api/admin/error-logs');
  } catch {
    return [];
  }
}

export async function deleteErrorLog(id: string, isAdmin: boolean): Promise<void> {
  if (!isAdmin) return;
  try {
    await api.del(`/api/admin/error-logs/${encodeURIComponent(id)}`);
  } catch {
    // ignore transient failures
  }
}

// Referenced to keep roundChips import parity with the previous module surface.
export { roundChips };
