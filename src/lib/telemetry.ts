import { api, fetchMe } from './api';

let initialized = false;
const reportedKeys = new Set<string>();
let reportsSentThisSession = 0;
const MAX_ERROR_REPORTS_PER_SESSION = 5;
let cachedCloudUid: string | null | undefined = undefined;

export interface TelemetryStatus {
  analyticsConfigured: boolean;
  sentryConfigured: boolean;
  pushConfigured: boolean;
}

function getSentryDsn(): string {
  return String(import.meta.env.VITE_SENTRY_DSN || '').trim();
}

export function getTelemetryStatus(): TelemetryStatus {
  return {
    analyticsConfigured: false,
    sentryConfigured: Boolean(getSentryDsn()),
    pushConfigured: false,
  };
}

function sanitize(input: unknown, max: number): string {
  return String(input || '').trim().slice(0, max);
}

function parseSentryStoreUrl(dsn: string): { url: string; publicKey: string } | null {
  try {
    const parsed = new URL(dsn);
    if (parsed.protocol !== 'https:' || !parsed.username) return null;
    const projectId = parsed.pathname.replace(/^\/+/, '').split('/')[0];
    if (!projectId || !/^[0-9]+$/.test(projectId)) return null;
    return {
      url: `https://${parsed.host}/api/${projectId}/store/`,
      publicKey: parsed.username,
    };
  } catch {
    return null;
  }
}

async function resolveCloudUid(): Promise<string | null> {
  if (cachedCloudUid !== undefined) return cachedCloudUid;
  try {
    const me = await fetchMe();
    cachedCloudUid = me.user?.uid ?? null;
  } catch {
    cachedCloudUid = null;
  }
  return cachedCloudUid;
}

export function reportClientError(
  source: string,
  error: unknown,
  path = '/'
): void {
  if (typeof window === 'undefined') return;
  const rawMsg =
    error instanceof Error
      ? error.message || error.name
      : typeof error === 'string'
      ? error
      : 'Unknown runtime error';
  const cleanMsg = sanitize(rawMsg, 240) || 'Unknown runtime error';
  const cleanSource = sanitize(source, 40) || 'app';
  const cleanPath = sanitize(path || window.location.hash || window.location.pathname, 100) || '/';

  const dedupeKey = `${cleanSource}:${cleanMsg.slice(0, 80)}`;
  if (reportedKeys.has(dedupeKey) || reportsSentThisSession >= MAX_ERROR_REPORTS_PER_SESSION) {
    return;
  }
  reportedKeys.add(dedupeKey);
  reportsSentThisSession += 1;

  // Optional Sentry HTTPS ingestion if VITE_SENTRY_DSN is configured
  const dsn = getSentryDsn();
  if (dsn) {
    const target = parseSentryStoreUrl(dsn);
    if (target) {
      fetch(`${target.url}?sentry_key=${encodeURIComponent(target.publicKey)}&sentry_version=7`, {
        method: 'POST',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          platform: 'javascript',
          level: 'error',
          message: cleanMsg,
          tags: { source: cleanSource, path: cleanPath },
          timestamp: Math.floor(Date.now() / 1000),
        }),
      }).catch(() => {
        // ignore telemetry delivery errors
      });
    }
  }

  // First-party error log (signed-in writes only; admin-only reads)
  void (async () => {
    const uid = await resolveCloudUid();
    if (!uid) return;
    try {
      await api.post('/api/me/error-logs', {
        source: cleanSource,
        message: cleanMsg,
        path: cleanPath,
      });
    } catch {
      // never cascade errors from error reporting
    }
  })();
}

export function trackEvent(
  eventName: string,
  params?: Record<string, string | number | boolean>
): void {
  // No third-party analytics in the Manus build; keep a dev-only breadcrumb.
  if (import.meta.env.DEV) {
    console.debug('[telemetry]', eventName.slice(0, 40), params ?? {});
  }
}

export function initTelemetry(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;
  void resolveCloudUid();

  window.addEventListener('error', (event) => {
    reportClientError('window_error', event.error || event.message, window.location.pathname);
  });

  window.addEventListener('unhandledrejection', (event) => {
    reportClientError('unhandled_rejection', event.reason, window.location.pathname);
  });
}
