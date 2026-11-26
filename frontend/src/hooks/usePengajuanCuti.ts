import { useCallback, useEffect, useState } from 'react';
import { apiService } from '@/api/apiService';
import type { PengajuanCuti } from '@/types';

const CUTI_STORAGE_KEY = 'sim_pengajuan_cuti';

const readStoredCuti = (): PengajuanCuti[] => {
  try {
    const saved = localStorage.getItem(CUTI_STORAGE_KEY);
    if (saved) {
      const parsed: unknown = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        return (parsed as PengajuanCuti[]).filter((p) => Boolean(p && p.id));
      }
    }
  } catch {
    // ignore storage errors
  }
  return [];
};

const writeStoredCuti = (list: PengajuanCuti[]) => {
  try {
    localStorage.setItem(CUTI_STORAGE_KEY, JSON.stringify(list));
    window.dispatchEvent(new Event('storage'));
  } catch {
    // ignore storage errors
  }
};

/**
 * Shared hook for cuti/izin submissions synced with PostgreSQL and localStorage cache.
 */
export const usePengajuanCuti = () => {
  const [cutiList, setCutiList] = useState<PengajuanCuti[]>(readStoredCuti);

  const syncFromServer = useCallback(async () => {
    const res = await apiService.getCuti();
    if (res.success && Array.isArray(res.data)) {
      setCutiList(res.data);
      try {
        localStorage.setItem(CUTI_STORAGE_KEY, JSON.stringify(res.data));
      } catch {
        // ignore
      }
      return;
    }
    setCutiList(readStoredCuti());
  }, []);

  useEffect(() => {
    const initTimer = window.setTimeout(() => {
      void syncFromServer();
    }, 0);
    const handleStorage = () => {
      setCutiList(readStoredCuti());
    };
    window.addEventListener('storage', handleStorage);
    const interval = window.setInterval(() => {
      void syncFromServer();
    }, 10000);
    return () => {
      window.clearTimeout(initTimer);
      window.removeEventListener('storage', handleStorage);
      window.clearInterval(interval);
    };
  }, [syncFromServer]);

  const createCuti = useCallback(
    async (itemBaru: PengajuanCuti): Promise<{ success: boolean; message?: string }> => {
      const res = await apiService.createCuti(itemBaru);
      if (!res.success && !res.fallback) {
        return { success: false, message: res.message || 'Gagal mengirim permohonan ke server.' };
      }
      const savedItem = res.success && res.data ? res.data : itemBaru;
      setCutiList((prev) => {
        const next = [savedItem, ...prev];
        writeStoredCuti(next);
        return next;
      });
      return { success: true };
    },
    [],
  );

  const updateCuti = useCallback(
    async (
      id: string,
      patchPayload: Partial<PengajuanCuti>,
    ): Promise<{ success: boolean; message?: string }> => {
      const res = await apiService.updateCuti(id, patchPayload);
      if (!res.success && !res.fallback) {
        return { success: false, message: res.message || 'Gagal memperbarui pengajuan.' };
      }
      setCutiList((prev) => {
        const next = prev.map((item) =>
          String(item.id) === id ? { ...item, ...patchPayload } : item,
        );
        writeStoredCuti(next);
        return next;
      });
      return { success: true };
    },
    [],
  );

  return {
    cutiList,
    createCuti,
    updateCuti,
  };
};

