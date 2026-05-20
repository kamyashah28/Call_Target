import type { AppNotification, NotificationAction, NotificationEntity } from './types';
import { randomId } from './lib/ids';

const NOTIFICATIONS_KEY = 'precision.notifications';

function safeParseArray(raw: string | null): AppNotification[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((n): n is AppNotification => {
      if (!n || typeof n !== 'object') return false;
      const anyN = n as any;
      return (
        typeof anyN.id === 'string' &&
        typeof anyN.entity === 'string' &&
        typeof anyN.action === 'string' &&
        typeof anyN.message === 'string' &&
        typeof anyN.createdAt === 'string' &&
        (typeof anyN.readAt === 'string' || anyN.readAt === null)
      );
    });
  } catch {
    return [];
  }
}

export function loadNotifications(): AppNotification[] {
  try {
    return safeParseArray(localStorage.getItem(NOTIFICATIONS_KEY));
  } catch {
    return [];
  }
}

export function saveNotifications(items: AppNotification[]) {
  try {
    localStorage.setItem(NOTIFICATIONS_KEY, JSON.stringify(items));
  } catch {
    // ignore storage failures
  }
}

export function buildNotification(input: {
  entity: NotificationEntity;
  action: NotificationAction;
  message: string;
  createdAt?: string;
}): AppNotification {
  return {
    id: randomId(),
    entity: input.entity,
    action: input.action,
    message: input.message,
    createdAt: input.createdAt ?? new Date().toISOString(),
    readAt: null,
  };
}

export function unreadCount(items: AppNotification[]): number {
  return items.reduce((sum, n) => sum + (n.readAt ? 0 : 1), 0);
}

export function markNotificationRead(
  items: AppNotification[],
  id: string,
  readAt = new Date().toISOString(),
): AppNotification[] {
  return items.map((n) => (n.id === id && !n.readAt ? { ...n, readAt } : n));
}

export function markAllRead(items: AppNotification[], readAt = new Date().toISOString()): AppNotification[] {
  return items.map((n) => (n.readAt ? n : { ...n, readAt }));
}
