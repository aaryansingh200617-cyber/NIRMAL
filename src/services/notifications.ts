/** In-app alerts plus optional Web Notifications (only while the app is open). */
import type { AlertItem, EnvironmentSnapshot, Preferences } from '../types';
import { STANDARD_SHORT } from '../utils/aqi/categories';
import { dayKey, fmtDateTime, uid } from '../utils/format';

export const notificationSupport = () => (typeof Notification === 'undefined' ? 'unsupported' : Notification.permission);

export async function requestNotificationPermission() {
  if (typeof Notification === 'undefined') return 'unsupported' as const;
  return Notification.requestPermission();
}

/** Returns an alert when the threshold is newly crossed (once per place, category and day). */
export function thresholdAlert(s: EnvironmentSnapshot, prefs: Preferences, existing: AlertItem[]): AlertItem | null {
  const r = s.reading;
  if (!prefs.alertsEnabled || !r?.category || r.aqi == null || r.aqi < prefs.alertThreshold) return null;
  const title = `${s.location.name}: ${r.category.label} air (${dayKey(r.timestamp, s.location.timezone)})`;
  if (existing.some((a) => a.title === title)) return null;
  return {
    id: uid(), createdAt: new Date().toISOString(), read: false, title,
    body: `${r.illustrative ? 'Illustrative, not live. ' : ''}${STANDARD_SHORT[r.standard]} ${r.aqi} is at or above your alert level of ${prefs.alertThreshold}. ${r.sourceLabel}, ${fmtDateTime(r.timestamp, s.location.timezone)}.`,
  };
}

export function showNotification(a: AlertItem) {
  if (notificationSupport() !== 'granted') return;
  try { new Notification(a.title, { body: a.body, tag: a.title, icon: '/favicon.svg' }); } catch { /* some mobile browsers require a service worker */ }
}
