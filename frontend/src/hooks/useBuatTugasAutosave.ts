import { useCallback, useEffect, useState } from 'react';
import type {
  KategoriTemplateSurat,
  Pegawai,
  UnitKerjaType,
} from '@/types';
import {
  DEFAULT_JAM_MULAI,
  DEFAULT_JAM_SELESAI,
} from '@/utils/penugasanHelpers';

const AUTOSAVE_DRAFT_KEY = 'sim_buat_tugas_autosave_draft';

const LOCKED_ASSIGNEE_ROLES = new Set(['SUPER_ADMIN', 'APPROVAL']);

const filterAssignablePegawai = (pegawaiList: Pegawai[]): Pegawai[] =>
  pegawaiList.filter(
    (p) => !LOCKED_ASSIGNEE_ROLES.has(String(p.role || '').trim().toUpperCase()),
  );

const buildInitialBuatTugasFormData = (
  totalTasksCount: number,
  pegawaiList: Pegawai[],
) => {
  const assignableList = filterAssignablePegawai(pegawaiList);
  return {
    nomorSurat: `DRAFT-ST/RBI/2026/${String(totalTasksCount + 1).padStart(3, '0')}`,
    perihal: '',
    unitKerja: 'RBI' as UnitKerjaType,
    kategoriTemplate: 'INDIVIDU' as KategoriTemplateSurat,
    pegawaiIds: assignableList[0] ? [assignableList[0].id] : [],
    tanggalMulai: '',
    tanggalSelesai: '',
    jamMulai: DEFAULT_JAM_MULAI,
    jamSelesai: DEFAULT_JAM_SELESAI,
    lokasiPenugasan: '',
    lokasiSpesifik: '',
    provinsiId: '',
    kotaId: '',
    koordinatLat: -6.9147,
    koordinatLng: 107.6098,
    deskripsi: '',
    dasarSuratDari: '',
    dasarSuratNomor: '',
    dasarSuratTanggal: '',
    sumberBiaya: 'PENYELENGGARA' as 'PENYELENGGARA' | 'DIPA' | 'LAINNYA',
    file: null as File | null,
    docMode: 'editor' as 'editor' | 'upload',
    dokumenDraftText: '',
    ttdUserPng: '',
    ttdUserSignerName: '',
    ttdUserSignedAt: '',
  };
};

export type BuatTugasFormData = ReturnType<typeof buildInitialBuatTugasFormData>;

export const useBuatTugasAutosave = (
  totalTasksCount: number,
  pegawaiList: Pegawai[],
) => {
  const [restoredDraft, setRestoredDraft] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(AUTOSAVE_DRAFT_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as {
          perihal?: string;
          deskripsi?: string;
          dokumenDraftText?: string;
        };
        return Boolean(parsed && (parsed.perihal || parsed.deskripsi || parsed.dokumenDraftText));
      }
    } catch {
      // ignore
    }
    return false;
  });

  const [formData, setFormData] = useState<BuatTugasFormData>(() => {
    const base = buildInitialBuatTugasFormData(totalTasksCount, pegawaiList);
    try {
      const saved = localStorage.getItem(AUTOSAVE_DRAFT_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<BuatTugasFormData>;
        if (parsed && (parsed.perihal || parsed.deskripsi || parsed.dokumenDraftText)) {
          const allowedIds = new Set(filterAssignablePegawai(pegawaiList).map((p) => p.id));
          const validSavedIds = Array.isArray(parsed.pegawaiIds)
            ? parsed.pegawaiIds.filter((id) => allowedIds.has(id))
            : [];
          return {
            ...base,
            ...parsed,
            pegawaiIds: validSavedIds.length > 0 ? validSavedIds : base.pegawaiIds,
            file: null,
          };
        }
      }
    } catch {
      // ignore invalid autosave
    }
    return base;
  });

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const { file: _ignoredFile, ...serializable } = formData;
        void _ignoredFile;
        localStorage.setItem(AUTOSAVE_DRAFT_KEY, JSON.stringify(serializable));
      } catch {
        // ignore storage quota errors
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [formData]);

  const clearAutosaveDraft = useCallback(() => {
    try {
      localStorage.removeItem(AUTOSAVE_DRAFT_KEY);
    } catch {
      // ignore
    }
  }, []);

  const resetFormToInitial = useCallback(() => {
    clearAutosaveDraft();
    setFormData(buildInitialBuatTugasFormData(totalTasksCount, pegawaiList));
    setRestoredDraft(false);
  }, [clearAutosaveDraft, totalTasksCount, pegawaiList]);

  return {
    formData,
    setFormData,
    restoredDraft,
    clearAutosaveDraft,
    resetFormToInitial,
  };
};

