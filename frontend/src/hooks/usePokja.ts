import { useCallback, useEffect, useState } from 'react';
import { apiService } from '@/api/apiService';
import type { PokjaItem } from '@/types';
import { DEFAULT_POKJA_ITEMS } from '@/utils/penugasanHelpers';

const POKJA_STORAGE_KEY = 'sim_pokjas';

const readStoredPokja = (): PokjaItem[] => {
  try {
    const saved = localStorage.getItem(POKJA_STORAGE_KEY);
    if (saved) {
      const parsed: unknown = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed as PokjaItem[];
      }
    }
  } catch {
    // ignore storage errors
  }
  return [...DEFAULT_POKJA_ITEMS];
};

const writeStoredPokja = (list: PokjaItem[]) => {
  try {
    localStorage.setItem(POKJA_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore storage errors
  }
};

/**
 * Shared hook for POKJA CRUD synced with PostgreSQL and localStorage cache.
 */
export const usePokja = () => {
  const [pokjas, setPokjas] = useState<PokjaItem[]>(readStoredPokja);

  useEffect(() => {
    let active = true;
    const fetchPokja = async () => {
      const res = await apiService.getPokja();
      if (active && res.success && Array.isArray(res.data)) {
        const nextPokjas = res.data.length > 0 ? res.data : [...DEFAULT_POKJA_ITEMS];
        setPokjas(nextPokjas);
        writeStoredPokja(nextPokjas);
      }
    };
    void fetchPokja();
    return () => {
      active = false;
    };
  }, []);

  const createPokja = useCallback(
    async (kode: string, nama: string): Promise<{ success: boolean; message?: string }> => {
      const id = `pokja-${Date.now()}`;
      const res = await apiService.createPokja({ id, kode, nama });
      if (!res.success && !res.fallback) {
        return { success: false, message: res.message || 'Gagal menambahkan POKJA.' };
      }
      const nextItem = res.success && res.data ? res.data : { id, kode, nama };
      setPokjas((items) => {
        const next = [...items, nextItem];
        writeStoredPokja(next);
        return next;
      });
      return { success: true };
    },
    [],
  );

  const updatePokja = useCallback(
    async (
      id: string | number,
      kode: string,
      nama: string,
    ): Promise<{ success: boolean; message?: string }> => {
      const res = await apiService.updatePokja(String(id), { kode, nama });
      if (!res.success && !res.fallback) {
        return { success: false, message: res.message || 'Gagal memperbarui POKJA.' };
      }
      setPokjas((items) => {
        const next = items.map((pokja) =>
          pokja.id === id
            ? res.success && res.data
              ? res.data
              : { ...pokja, kode, nama }
            : pokja,
        );
        writeStoredPokja(next);
        return next;
      });
      return { success: true };
    },
    [],
  );

  const deletePokja = useCallback(
    async (id: string | number): Promise<{ success: boolean; message?: string }> => {
      const res = await apiService.deletePokja(String(id));
      if (!res.success && !res.fallback) {
        return { success: false, message: res.message || 'Gagal menghapus POKJA.' };
      }
      setPokjas((items) => {
        const next = items.filter((item) => item.id !== id);
        writeStoredPokja(next);
        return next;
      });
      return { success: true };
    },
    [],
  );

  return {
    pokjas,
    createPokja,
    updatePokja,
    deletePokja,
  };
};

