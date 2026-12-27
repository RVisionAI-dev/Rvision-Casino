export function isPushConfigured(): boolean {
  // FCM was removed in the Manus migration; browser notifications are used instead.
  return false;
}

export interface PushOptInResult {
  granted: boolean;
  fcmToken: string;
  mode: 'fcm' | 'browser' | 'denied' | 'unsupported';
}

export async function enablePushNotifications(): Promise<PushOptInResult> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { granted: false, fcmToken: '', mode: 'unsupported' };
  }

  const perm = await Notification.requestPermission();
  if (perm !== 'granted') {
    return { granted: false, fcmToken: '', mode: 'denied' };
  }

  return { granted: true, fcmToken: '', mode: 'browser' };
}
