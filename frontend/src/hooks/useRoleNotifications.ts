import { useCallback, useEffect, useState } from 'react';
import { apiService } from '@/api/apiService';
import type { AppNotificationItem } from '@/types';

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

  useEffect(() => {
    let active = true;
    const fetchNotifications = async () => {
      const res = await apiService.getNotifikasi(role);
      if (active && res.success && Array.isArray(res.data)) {
        const items = res.data as T[];
        setNotifications(items);
        writeCachedNotifications(storageKey, items);
      }
    };
    void fetchNotifications();
    return () => {
      active = false;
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
    markAllRead,
    toggleRead,
    deleteNotification,
    clearAll,
  };
};

