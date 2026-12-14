import { useCallback, useEffect, useState } from 'react';
import { apiService } from '@/api/apiService';
import type { AppNotificationItem } from '@/types';

const NOTIF_SYNC_EVENT = 'sim-notifikasi-updated';

export const ROLE_NOTIF_STORAGE_KEYS: Record<string, string> = {
  SUPER_ADMIN: 'sim_superadmin_notifications',
  ADMIN: 'sim_admin_notifications',
  APPROVAL: 'sim_approval_notifications',
  USER: 'sim_user_notifications',
};

export const normalizeNotificationRole = (role?: string): string => {
  const upper = (role || 'USER').trim().toUpperCase();
  if (upper === 'SUPER_ADMIN' || upper === 'ADMIN' || upper === 'APPROVAL') {
    return upper;
  }
  return 'USER';
};

export const getRoleNotificationStorageKey = (role?: string, userId?: string): string => {
  const normalized = normalizeNotificationRole(role);
  const baseKey = ROLE_NOTIF_STORAGE_KEYS[normalized] || 'sim_user_notifications';
  return userId ? `${baseKey}:${userId}` : baseKey;
};

export const emitNotificationsUpdated = () => {
  window.dispatchEvent(new Event(NOTIF_SYNC_EVENT));
};

const readCachedNotifications = <T extends AppNotificationItem>(storageKey: string): T[] => {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved) {
      const parsed: unknown = JSON.parse(saved);
      if (Array.isArray(parsed)) return parsed as T[];
    }
  } catch {
    // ignore storage errors
  }
  return [];
};

const writeCachedNotifications = <T extends AppNotificationItem>(storageKey: string, list: T[]) => {
  try {
    localStorage.setItem(storageKey, JSON.stringify(list));
  } catch {
    // ignore storage errors
  }
};

/**
 * Shared hook to load and mutate role-scoped notifications (PostgreSQL + localStorage cache).
 */
export const useRoleNotifications = <T extends AppNotificationItem>(
  role: string,
  storageKey: string,
) => {
  const [notifications, setNotifications] = useState<T[]>(() =>
    readCachedNotifications<T>(storageKey),
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const res = await apiService.getNotifikasi(role);
    if (res.success && Array.isArray(res.data)) {
      const items = res.data as T[];
      setNotifications(items);
      writeCachedNotifications(storageKey, items);
    }
  }, [role, storageKey]);

  useEffect(() => {
    let active = true;
    const syncNow = async () => {
      const res = await apiService.getNotifikasi(role);
      if (active && res.success && Array.isArray(res.data)) {
        const items = res.data as T[];
        setNotifications(items);
        writeCachedNotifications(storageKey, items);
      }
    };

    void syncNow();
    const intervalId = window.setInterval(() => {
      void syncNow();
    }, 15000);
    const handleFocus = () => {
      void syncNow();
    };
    const handleSyncEvent = () => {
      setNotifications(readCachedNotifications<T>(storageKey));
      void syncNow();
    };

    window.addEventListener('focus', handleFocus);
    window.addEventListener(NOTIF_SYNC_EVENT, handleSyncEvent);
    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener(NOTIF_SYNC_EVENT, handleSyncEvent);
    };
  }, [role, storageKey]);

  const updateList = useCallback(
    (updater: (prev: T[]) => T[]) => {
      setNotifications((prev) => {
        const next = updater(prev);
        writeCachedNotifications(storageKey, next);
        return next;
      });
    },
    [storageKey],
  );

  const rollbackList = useCallback(
    (previous: T[], message: string) => {
      setNotifications(previous);
      writeCachedNotifications(storageKey, previous);
      setErrorMsg(message);
    },
    [storageKey],
  );

  const markAllRead = useCallback(async () => {
    setErrorMsg(null);
    const previous = notifications;
    updateList((prev) => prev.map((n) => ({ ...n, unread: false })));
    const res = await apiService.markAllNotifikasiRead(role);
    if (!res.success && !res.fallback) {
      rollbackList(previous, res.message || 'Gagal menandai seluruh notifikasi.');
    } else {
      emitNotificationsUpdated();
    }
  }, [notifications, role, updateList, rollbackList]);

  const toggleRead = useCallback(
    async (id: string) => {
      setErrorMsg(null);
      const target = notifications.find((n) => n.id === id);
      if (!target) return;
      const previous = notifications;
      updateList((prev) => prev.map((n) => (n.id === id ? { ...n, unread: !n.unread } : n)));
      const res = await apiService.updateNotifikasi(id, !target.unread);
      if (!res.success && !res.fallback) {
        rollbackList(previous, res.message || 'Gagal memperbarui status notifikasi.');
      } else {
        emitNotificationsUpdated();
      }
    },
    [notifications, updateList, rollbackList],
  );

  const deleteNotification = useCallback(
    async (id: string) => {
      setErrorMsg(null);
      const previous = notifications;
      updateList((prev) => prev.filter((n) => n.id !== id));
      const res = await apiService.deleteNotifikasi(id);
      if (!res.success && !res.fallback) {
        rollbackList(previous, res.message || 'Gagal menghapus notifikasi.');
      } else {
        emitNotificationsUpdated();
      }
    },
    [notifications, updateList, rollbackList],
  );

  const clearAll = useCallback(
    async (confirmMessage: string) => {
      if (!confirm(confirmMessage)) return;
      setErrorMsg(null);
      const previous = notifications;
      updateList(() => []);
      const res = await apiService.clearNotifikasi(role);
      if (!res.success && !res.fallback) {
        rollbackList(previous, res.message || 'Gagal menghapus seluruh notifikasi.');
      } else {
        emitNotificationsUpdated();
      }
    },
    [notifications, role, updateList, rollbackList],
  );

  const unreadCount = notifications.filter((n) => n.unread).length;

  return {
    notifications,
    unreadCount,
    errorMsg,
    clearError: () => setErrorMsg(null),
    refresh,
    markAllRead,
    toggleRead,
    deleteNotification,
    clearAll,
  };
};

