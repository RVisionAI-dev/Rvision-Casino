import type { UserProfile } from '../types/casino';

/** Signed-in Manus identity (replaces the Firebase `User` object). */
export interface CloudUser {
  uid: string;
  displayName: string;
  email: string;
  emailVerified: boolean;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    ...init,
  });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    const message =
      data && typeof data === 'object' && 'error' in data
        ? String((data as { error?: unknown }).error || `Request failed (${res.status})`)
        : `Request failed (${res.status})`;
    throw new Error(message);
  }
  return data as T;
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'POST', body: JSON.stringify(body ?? {}) }),
  put: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'PUT', body: JSON.stringify(body ?? {}) }),
  del: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
};

export interface MeResponse {
  user: CloudUser | null;
  profile: UserProfile | null;
  isAdmin: boolean;
}

export interface BootstrapResponse {
  user: CloudUser;
  profile: UserProfile;
  bets: import('../types/casino').BetRecord[];
  transactions: import('../types/casino').CashierTransaction[];
  isAdmin: boolean;
}

/** Begin Manus OAuth sign-in (full-page redirect to the server login route). */
export function startManusLogin(): void {
  window.location.href = '/api/auth/login';
}

export async function fetchMe(): Promise<MeResponse> {
  return api.get<MeResponse>('/api/auth/me');
}

export async function logoutManus(): Promise<void> {
  try {
    await api.post('/api/auth/logout', {});
  } catch {
    // ignore: cookie is cleared server-side when reachable; local state resets anyway
  }
}
