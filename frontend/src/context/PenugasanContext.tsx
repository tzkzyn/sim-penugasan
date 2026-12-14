import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import type {
  AjuanSuratTugas,
  Pegawai,
  StatusSuratTugas,
  TemplateSuratResmi,
  UnitKerjaType,
} from '@/types';
import { apiService } from '@/api/apiService';
import { dummyAjuanSuratTugas, dummyPegawaiList, syncDummyPegawaiList } from '@/data/dummyData';
import { useAuth } from '@/hooks/useAuth';
import {
  deriveUsernameFromEmail,
  formatDateTimeShort,
  formatLocalTimestamp,
  toIsoDateString,
} from '@/utils/formatter';
import {
  buildUniqueNomorSurat,
  downloadFileUrl,
} from '@/utils/penugasanHelpers';
import {
  isPegawaiMatch,
  normalizeTaskList,
  normalizeTemplateList,
  TEMPLATE_STORAGE_KEY,
} from '@/utils/penugasanNormalizers';

interface PenugasanActionResult<T = void> {
  success: boolean;
  data?: T;
  message?: string;
}

interface PenugasanContextType {
  tasks: AjuanSuratTugas[];
  myTasks: AjuanSuratTugas[];
  pegawaiList: Pegawai[];
  templates: TemplateSuratResmi[];
  isLoading: boolean;
  isSyncing: boolean;
  loadError: string | null;
  isUsingCache: boolean;
  lastUpdated: string | null;
  createTask: (newTaskData: Partial<AjuanSuratTugas>) => Promise<AjuanSuratTugas>;
  updateTaskStatus: (id: string, status: string) => Promise<void>;
  updateTask: (id: string, updatedData: Partial<AjuanSuratTugas>) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  refreshTasks: () => Promise<void>;
  refreshAll: () => Promise<void>;
  addPegawai: (newPegawaiData: Partial<Pegawai>) => Promise<PenugasanActionResult<Pegawai>>;
  updatePegawai: (id: string, updatedData: Partial<Pegawai>) => Promise<PenugasanActionResult<Pegawai>>;
  deletePegawai: (id: string) => Promise<PenugasanActionResult>;
  refreshPegawai: () => Promise<void>;
  saveTemplate: (
    tpl: Omit<TemplateSuratResmi, 'id' | 'diperbaruiPada'> & { id?: string },
  ) => Promise<{ data: TemplateSuratResmi; persistedToDb: boolean }>;
  deleteTemplate: (id: string) => Promise<void>;
  toggleTemplateActive: (id: string) => Promise<void>;
  refreshTemplates: () => Promise<void>;
  downloadTemplateDocx: (tpl: TemplateSuratResmi) => Promise<boolean>;
}

const PenugasanContext = createContext<PenugasanContextType | undefined>(undefined);

export const PenugasanProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [tasks, setTasks] = useState<AjuanSuratTugas[]>(() => {
    try {
      const saved = localStorage.getItem('sim_penugasan_live_tasks');
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return normalizeTaskList(parsed);
        }
      }
      return dummyAjuanSuratTugas;
    } catch {
      return dummyAjuanSuratTugas;
    }
  });
  const [pegawaiList, setPegawaiList] = useState<Pegawai[]>(() => [...dummyPegawaiList]);
  const [templates, setTemplates] = useState<TemplateSuratResmi[]>(() => {
    try {
      const saved = localStorage.getItem(TEMPLATE_STORAGE_KEY);
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        return normalizeTemplateList(parsed);
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });
  const [isLoading, setIsLoading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isUsingCache, setIsUsingCache] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  const syncTemplates = useCallback((nextTemplates: TemplateSuratResmi[]) => {
    setTemplates(nextTemplates);
    try {
      const lightweight = nextTemplates.map((item) => {
        const copy = {
          ...item,
          hasFileDocx: Boolean(item.hasFileDocx || item.fileDocxDataUrl || item.fileNamaAsli),
        };
        delete copy.fileDocxDataUrl;
        return copy;
      });
      localStorage.setItem(TEMPLATE_STORAGE_KEY, JSON.stringify(lightweight));
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === TEMPLATE_STORAGE_KEY && e.newValue) {
        try {
          const parsed: unknown = JSON.parse(e.newValue);
          setTemplates(normalizeTemplateList(parsed));
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const tasksRef = useRef(tasks);
  const pendingTaskMutationsRef = useRef(0);

  const persistTasks = useCallback((taskList: AjuanSuratTugas[]) => {
    tasksRef.current = taskList;
    try {
      localStorage.setItem('sim_penugasan_live_tasks', JSON.stringify(taskList));
    } catch {
      // ignore storage errors
    }
  }, []);

  const syncTasks = useCallback(
    (taskList: AjuanSuratTugas[]) => {
      setTasks(taskList);
      persistTasks(taskList);
    },
    [persistTasks],
  );

  const syncPegawai = useCallback((nextList: Pegawai[]) => {
    setPegawaiList(nextList);
    syncDummyPegawaiList(nextList);
  }, []);

  const refreshTasks = useCallback(async () => {
    try {
      const res = await apiService.getTugas();
      // Jangan menimpa perubahan optimistis yang masih menunggu respons server.
      if (pendingTaskMutationsRef.current > 0) return;
      if (res.success && Array.isArray(res.data)) {
        syncTasks(normalizeTaskList(res.data));
        setLoadError(null);
        setIsUsingCache(false);
        setLastUpdated(new Date().toISOString());
      } else {
        setLoadError('Gagal memuat data terbaru dari server. Menampilkan data cache terakhir.');
        setIsUsingCache(true);
      }
    } catch {
      setLoadError('Server tidak dapat dihubungi. Menampilkan data cache terakhir.');
      setIsUsingCache(true);
    }
  }, [syncTasks]);

  const refreshPegawai = useCallback(async () => {
    try {
      const res = await apiService.getPegawai();
      if (res.success && Array.isArray(res.data)) {
        syncPegawai(res.data);
      } else {
        setLoadError('Gagal memuat data pegawai dari server. Menampilkan data cache/bawaan.');
        setIsUsingCache(true);
      }
    } catch {
      setLoadError('Server pegawai tidak dapat dihubungi. Menampilkan data cache/bawaan.');
      setIsUsingCache(true);
    }
  }, [syncPegawai]);

  const refreshTemplates = useCallback(async () => {}, []);

  const refreshAll = useCallback(async () => {
    setIsSyncing(true);
    try {
      await Promise.all([refreshTasks(), refreshPegawai()]);
    } finally {
      setIsSyncing(false);
    }
  }, [refreshTasks, refreshPegawai]);

  const isBackgroundSyncingRef = useRef(false);

  useEffect(() => {
    if (!user) return;
    const syncAll = async () => {
      if (isBackgroundSyncingRef.current) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      isBackgroundSyncingRef.current = true;
      try {
        await Promise.all([refreshTasks(), refreshPegawai()]);
      } finally {
        isBackgroundSyncingRef.current = false;
      }
    };
    const initialTimer = window.setTimeout(() => {
      void syncAll();
    }, 0);
    // Polling latar 15 detik dengan penjaga in-flight & tab aktif
    const interval = window.setInterval(() => {
      void syncAll();
    }, 15_000);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void syncAll();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [user, refreshTasks, refreshPegawai, refreshTemplates]);

  const createTask = async (newTaskData: Partial<AjuanSuratTugas>): Promise<AjuanSuratTugas> => {
    setIsLoading(true);
    const nowIso = new Date().toISOString();
    const newTask: AjuanSuratTugas = {
      id: newTaskData.id || `st-${Date.now()}`,
      nomorSurat:
        newTaskData.nomorSurat ||
        buildUniqueNomorSurat(tasksRef.current, (sequence) => {
          const year = new Date().getFullYear();
          return `ST/${String(sequence).padStart(3, '0')}/${year}`;
        }),
      perihal: newTaskData.perihal || 'Penugasan Baru',
      pengaju: (newTaskData.pengaju || dummyPegawaiList[0]) as Pegawai,
      pegawaiDitugaskan: newTaskData.pegawaiDitugaskan || [],
      unitKerja: (newTaskData.unitKerja || 'RBI') as UnitKerjaType,
      kategoriTemplate: newTaskData.kategoriTemplate,
      tanggalMulai: newTaskData.tanggalMulai || toIsoDateString(),
      tanggalSelesai: newTaskData.tanggalSelesai || toIsoDateString(),
      jamMulai: newTaskData.jamMulai,
      jamSelesai: newTaskData.jamSelesai,
      lokasiPenugasan: newTaskData.lokasiPenugasan || 'Kantor Pusat',
      lokasiSpesifik: newTaskData.lokasiSpesifik,
      koordinat: newTaskData.koordinat || [-6.9147, 107.6098],
      deskripsi: newTaskData.deskripsi || '',
      dasarSuratDari: newTaskData.dasarSuratDari,
      dasarSuratNomor: newTaskData.dasarSuratNomor,
      dasarSuratTanggal: newTaskData.dasarSuratTanggal,
      sumberBiaya: newTaskData.sumberBiaya,
      namaKepala: newTaskData.namaKepala,
      fileDraftUrl: newTaskData.fileDraftUrl,
      fileDraftNama: newTaskData.fileDraftNama,
      isExternalSinde: newTaskData.isExternalSinde,
      dokumenDraftText: newTaskData.dokumenDraftText,
      ttdDigitalPng: newTaskData.ttdDigitalPng,
      ttdSignerName: newTaskData.ttdSignerName,
      ttdSignedAt: newTaskData.ttdSignedAt,
      ttdUserPng: newTaskData.ttdUserPng,
      ttdUserSignerName: newTaskData.ttdUserSignerName,
      ttdUserSignedAt: newTaskData.ttdUserSignedAt,
      ttdApprovalPng: newTaskData.ttdApprovalPng,
      ttdApprovalSignerName: newTaskData.ttdApprovalSignerName,
      ttdApprovalSignedAt: newTaskData.ttdApprovalSignedAt,
      createdAt: newTaskData.createdAt || nowIso,
      updatedAt: newTaskData.updatedAt || nowIso,
      terbitAt:
        newTaskData.terbitAt ||
        (newTaskData.status === 'SURAT_TERBIT' ? nowIso : undefined),
      status: newTaskData.status || 'DRAFT',
      workflow: newTaskData.workflow || [
        {
          stage: 'DRAFT',
          label: 'Pengajuan Surat Tugas',
          actor: 'Pengaju',
          tanggal: formatLocalTimestamp(),
          status: 'COMPLETED',
          catatan: 'Pengajuan surat tugas telah masuk ke sistem antrean.',
        },
        {
          stage: 'VERIFIKASI_SUBBAGIAN',
          label: 'Verifikasi Subbagian',
          actor: 'Kasubag',
          status: 'IN_PROGRESS',
          catatan: 'Menunggu telaah kelengkapan tugas.',
        },
        {
          stage: 'PERSETUJUAN_PIMPINAN',
          label: 'Persetujuan Pimpinan',
          actor: 'Pimpinan',
          status: 'PENDING',
        },
        {
          stage: 'SURAT_TERBIT',
          label: 'Penerbitan Surat Resmi',
          actor: 'Tata Usaha',
          status: 'PENDING',
        },
      ],
    };

    const previousTasks = tasksRef.current;
    const nextTasks = [newTask, ...tasksRef.current];
    syncTasks(nextTasks);

    const res = await apiService.createTugas(newTask);
    if (res.success) {
      if (res.data) {
        syncTasks(normalizeTaskList([res.data, ...previousTasks]));
      }
      setLoadError(null);
      setIsUsingCache(false);
      setIsLoading(false);
      return res.data || newTask;
    }

    if (!res.fallback) {
      if (tasksRef.current === nextTasks) {
        syncTasks(previousTasks);
      }
      const errMsg = res.message || 'Pengajuan ditolak oleh server.';
      setLoadError(errMsg);
      setIsLoading(false);
      throw new Error(errMsg);
    }

    setLoadError('Gagal menyinkronkan pengajuan ke server. Data tersimpan sementara di cache lokal.');
    setIsUsingCache(true);
    setIsLoading(false);
    return newTask;
  };

  const updateTaskStatus = async (id: string, status: string): Promise<void> => {
    const previousTasks = tasksRef.current;
    const nowIso = new Date().toISOString();
    const nowLocalTs = formatLocalTimestamp();
    const nextTasks: AjuanSuratTugas[] = tasksRef.current.map((t) => {
      if (t.id === id) {
        return {
          ...t,
          status: status as StatusSuratTugas,
          updatedAt: nowIso,
          terbitAt: status === 'SURAT_TERBIT' ? t.terbitAt || nowIso : t.terbitAt,
          workflow: (t.workflow || []).map((w) => {
            if (status === 'SURAT_TERBIT') {
              return { ...w, status: 'COMPLETED', tanggal: w.tanggal || nowLocalTs };
            }
            if (status === 'DITOLAK' && w.stage === 'PERSETUJUAN_PIMPINAN') {
              return { ...w, status: 'REJECTED', tanggal: w.tanggal || nowLocalTs };
            }
            return w;
          }),
        };
      }
      return t;
    });

    syncTasks(nextTasks);

    const res = await apiService.updateStatusTugas(id, status);
    if (res.success) {
      setLoadError(null);
      setIsUsingCache(false);
      return;
    }

    if (!res.fallback) {
      if (tasksRef.current === nextTasks) {
        syncTasks(previousTasks);
      }
      const errMsg = res.message || 'Perubahan status ditolak oleh server.';
      setLoadError(errMsg);
      throw new Error(errMsg);
    }

    setLoadError('Gagal mengirim pembaruan status ke server. Perubahan tersimpan di cache lokal.');
    setIsUsingCache(true);
  };

  const updateTask = async (id: string, updatedData: Partial<AjuanSuratTugas>): Promise<void> => {
    const previousTasks = tasksRef.current;
    const nowIso = new Date().toISOString();
    const nextTasks: AjuanSuratTugas[] = tasksRef.current.map((t) => {
      if (t.id === id) {
        return {
          ...t,
          ...updatedData,
          updatedAt: nowIso,
          ...(updatedData.status === 'SURAT_TERBIT'
            ? { terbitAt: updatedData.terbitAt || t.terbitAt || nowIso }
            : {}),
        };
      }
      return t;
    });

    syncTasks(nextTasks);

    const res = await apiService.updateTugas(id, updatedData);
    if (res.success) {
      setLoadError(null);
      setIsUsingCache(false);
      return;
    }

    if (!res.fallback) {
      if (tasksRef.current === nextTasks) {
        syncTasks(previousTasks);
      }
      const errMsg = res.message || 'Pembaruan data ditolak oleh server.';
      setLoadError(errMsg);
      throw new Error(errMsg);
    }

    setLoadError('Gagal menyimpan perubahan ke server. Perubahan tersimpan di cache lokal.');
    setIsUsingCache(true);
  };

  const deleteTask = async (id: string): Promise<void> => {
    const previousTasks = tasksRef.current;
    const nextTasks = tasksRef.current.filter((t) => t.id !== id);
    syncTasks(nextTasks);

    const res = await apiService.deleteTugas(id);
    if (res.success) {
      setLoadError(null);
      setIsUsingCache(false);
      return;
    }

    if (!res.fallback) {
      if (tasksRef.current === nextTasks) {
        syncTasks(previousTasks);
      }
      const errMsg = res.message || 'Penghapusan data ditolak oleh server.';
      setLoadError(errMsg);
      throw new Error(errMsg);
    }

    setLoadError('Gagal menghapus data di server. Perubahan tersimpan di cache lokal.');
    setIsUsingCache(true);
  };

  const addPegawai = async (
    newPegawaiData: Partial<Pegawai>,
  ): Promise<PenugasanActionResult<Pegawai>> => {
    const nama = (newPegawaiData.nama || '').trim();
    const nip = (newPegawaiData.nip || '').trim();
    const jabatan = (newPegawaiData.jabatan || '').trim();
    const email = newPegawaiData.email?.trim() || undefined;
    const rawUsername = newPegawaiData.username?.trim().toLowerCase();
    const derivedFromEmail = deriveUsernameFromEmail(email);
    const derivedFromNama = nama
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '.')
      .replace(/^\.+|\.+$/g, '');
    const username = rawUsername || derivedFromEmail || derivedFromNama || nip.toLowerCase();
    const rawPassword = newPegawaiData.password?.trim() || '';
    const resolvedRole = newPegawaiData.role || 'PEGAWAI';
    const requiresAccountPassword =
      resolvedRole === 'ADMIN' || resolvedRole === 'SUPER_ADMIN';

    if (!nama || !nip) {
      return { success: false, message: 'Nama dan NIP pegawai wajib diisi.' };
    }
    if (!jabatan) {
      return { success: false, message: 'Jabatan pegawai wajib diisi.' };
    }
    if (requiresAccountPassword && !rawPassword) {
      return {
        success: false,
        message: 'Password akun wajib diisi (minimal 6 karakter).',
      };
    }
    if (rawPassword && rawPassword.length < 6) {
      return { success: false, message: 'Password akun minimal 6 karakter.' };
    }
    if (pegawaiList.some((p) => p.nip.trim() === nip)) {
      return { success: false, message: `NIP ${nip} sudah terdaftar.` };
    }
    if (
      username &&
      pegawaiList.some((p) => p.username?.trim().toLowerCase() === username)
    ) {
      return {
        success: false,
        message: `Username "${username}" sudah digunakan oleh pegawai lain.`,
      };
    }

    const candidate: Pegawai = {
      id: newPegawaiData.id?.trim() || `peg-${Date.now()}`,
      nama,
      nip,
      unitKerja: (newPegawaiData.unitKerja || 'RBI') as UnitKerjaType,
      jabatan,
      pangkatGolongan: newPegawaiData.pangkatGolongan?.trim() || undefined,
      telepon: newPegawaiData.telepon?.trim() || undefined,
      email,
      fotoAvatar: newPegawaiData.fotoAvatar?.trim() || undefined,
      username,
      password: rawPassword || undefined,
      role: resolvedRole,
    };

    const res = await apiService.createPegawai(candidate);
    if (res.success && res.data) {
      syncPegawai([...pegawaiList, res.data]);
      return { success: true, data: res.data };
    }
    if (!res.fallback) {
      return {
        success: false,
        message: res.message || 'Gagal menyimpan pegawai baru ke database.',
      };
    }

    const { password: _ignoredPwd, ...safeCandidate } = candidate;
    void _ignoredPwd;
    syncPegawai([...pegawaiList, safeCandidate]);
    return {
      success: true,
      data: safeCandidate,
      message: 'Backend offline: data pegawai disimpan sementara di browser.',
    };
  };

  const updatePegawai = async (
    id: string,
    updatedData: Partial<Pegawai>,
  ): Promise<PenugasanActionResult<Pegawai>> => {
    const existing = pegawaiList.find((p) => p.id === id);
    if (!existing) {
      return { success: false, message: 'Data pegawai tidak ditemukan.' };
    }

    const nextNip =
      updatedData.nip !== undefined ? updatedData.nip.trim() : existing.nip;
    const nextUsername =
      updatedData.username !== undefined
        ? updatedData.username.trim().toLowerCase() || existing.username
        : existing.username;
    const trimmedPassword =
      updatedData.password !== undefined ? updatedData.password.trim() : '';

    if (trimmedPassword && trimmedPassword.length < 6) {
      return { success: false, message: 'Password akun minimal 6 karakter.' };
    }
    if (
      nextNip &&
      pegawaiList.some((p) => p.id !== id && p.nip.trim() === nextNip)
    ) {
      return {
        success: false,
        message: `NIP ${nextNip} sudah digunakan oleh pegawai lain.`,
      };
    }
    if (
      nextUsername &&
      pegawaiList.some(
        (p) => p.id !== id && p.username?.trim().toLowerCase() === nextUsername,
      )
    ) {
      return {
        success: false,
        message: `Username "${nextUsername}" sudah digunakan oleh pegawai lain.`,
      };
    }

    const merged: Pegawai = {
      ...existing,
      ...updatedData,
      id: existing.id,
      nama: updatedData.nama !== undefined ? updatedData.nama.trim() || existing.nama : existing.nama,
      nip: nextNip || existing.nip,
      jabatan:
        updatedData.jabatan !== undefined
          ? updatedData.jabatan.trim() || existing.jabatan
          : existing.jabatan,
      username: nextUsername,
      password: trimmedPassword || existing.password,
    };

    const res = await apiService.updatePegawai(id, merged);
    if (res.success && res.data) {
      const nextList = pegawaiList.map((p) => (p.id === id ? res.data! : p));
      syncPegawai(nextList);
      return { success: true, data: res.data };
    }
    if (!res.fallback) {
      return {
        success: false,
        message: res.message || 'Gagal memperbarui data pegawai.',
      };
    }

    const { password: _ignoredPwd, ...safeMerged } = merged;
    void _ignoredPwd;
    const nextList = pegawaiList.map((p) => (p.id === id ? safeMerged : p));
    syncPegawai(nextList);
    return { success: true, data: safeMerged };
  };

  const deletePegawai = async (id: string): Promise<PenugasanActionResult> => {
    const target = pegawaiList.find((p) => p.id === id);
    const superAdminCount = pegawaiList.filter((p) => p.role === 'SUPER_ADMIN').length;
    if (target?.role === 'SUPER_ADMIN' && superAdminCount <= 1) {
      return {
        success: false,
        message: 'Minimal harus ada 1 akun Super Admin aktif. Tambahkan Super Admin lain terlebih dahulu sebelum menghapus akun ini.',
      };
    }

    const res = await apiService.deletePegawai(id);
    if (res.success) {
      syncPegawai(pegawaiList.filter((p) => p.id !== id));
      return { success: true };
    }
    if (!res.fallback) {
      return {
        success: false,
        message: res.message || 'Gagal menghapus pegawai dari database.',
      };
    }

    syncPegawai(pegawaiList.filter((p) => p.id !== id));
    return { success: true };
  };

  const saveTemplate = useCallback(
    async (
      tpl: Omit<TemplateSuratResmi, 'id' | 'diperbaruiPada'> & { id?: string },
    ): Promise<{ data: TemplateSuratResmi; persistedToDb: boolean }> => {
      const previousTemplates = templates;
      const nowStr = formatDateTimeShort();
      if (tpl.id) {
        const existing = templates.find((item) => item.id === tpl.id);
        if (existing) {
          const updated: TemplateSuratResmi = {
            ...existing,
            ...tpl,
            id: existing.id,
            diperbaruiPada: nowStr,
          };
          syncTemplates(templates.map((item) => (item.id === existing.id ? updated : item)));
          const res = await apiService.updateTemplate(existing.id, updated);
          if (res.success && res.data) {
            setLoadError(null);
            setIsUsingCache(false);
            return { data: res.data, persistedToDb: true };
          }
          if (!res.fallback && res.status !== 404) {
            syncTemplates(previousTemplates);
            const errMsg = res.message || 'Gagal memperbarui template surat.';
            setLoadError(errMsg);
            throw new Error(errMsg);
          }
          if (res.status === 404) {
            // Jika belum ada di DB (misalnya baru dibuat offline sebelumnya), coba create
            const createRes = await apiService.createTemplate(updated);
            if (createRes.success && createRes.data) {
              setLoadError(null);
              setIsUsingCache(false);
              return { data: createRes.data, persistedToDb: true };
            }
            if (!createRes.fallback) {
              syncTemplates(previousTemplates);
              const errMsg = createRes.message || 'Gagal menyimpan template surat ke database.';
              setLoadError(errMsg);
              throw new Error(errMsg);
            }
          }
          return { data: updated, persistedToDb: false };
        }
      }
      const created: TemplateSuratResmi = {
        ...tpl,
        id: tpl.id || `TPL-${Date.now()}`,
        diperbaruiPada: nowStr,
      };
      syncTemplates([created, ...templates]);
      const res = await apiService.createTemplate(created);
      if (res.success && res.data) {
        setLoadError(null);
        setIsUsingCache(false);
        return { data: res.data, persistedToDb: true };
      }
      if (!res.fallback) {
        syncTemplates(previousTemplates);
        const errMsg = res.message || 'Gagal menyimpan template surat ke database.';
        setLoadError(errMsg);
        throw new Error(errMsg);
      }
      return { data: created, persistedToDb: false };
    },
    [templates, syncTemplates],
  );

  const deleteTemplate = useCallback(
    async (id: string) => {
      const previousTemplates = templates;
      syncTemplates(templates.filter((item) => item.id !== id));
      const res = await apiService.deleteTemplate(id);
      if (res.success) {
        setLoadError(null);
        setIsUsingCache(false);
        return;
      }
      if (!res.fallback && res.status !== 404) {
        syncTemplates(previousTemplates);
        const errMsg = res.message || 'Gagal menghapus template surat.';
        setLoadError(errMsg);
        throw new Error(errMsg);
      }
      if (res.fallback) {
        setLoadError('Gagal menghapus template di server. Perubahan tersimpan di cache lokal.');
        setIsUsingCache(true);
      }
    },
    [templates, syncTemplates],
  );

  const toggleTemplateActive = useCallback(
    async (id: string) => {
      const target = templates.find((item) => item.id === id);
      if (!target) return;
      const previousTemplates = templates;
      const nextAktif = !target.aktif;
      syncTemplates(
        templates.map((item) => (item.id === id ? { ...item, aktif: nextAktif } : item)),
      );
      const res = await apiService.updateTemplate(id, { aktif: nextAktif });
      if (res.success) {
        setLoadError(null);
        setIsUsingCache(false);
        return;
      }
      if (!res.fallback && res.status !== 404) {
        syncTemplates(previousTemplates);
        const errMsg = res.message || 'Gagal memperbarui status template surat.';
        setLoadError(errMsg);
        throw new Error(errMsg);
      }
      if (res.fallback) {
        setLoadError('Gagal memperbarui status template di server. Perubahan tersimpan di cache lokal.');
        setIsUsingCache(true);
      }
    },
    [templates, syncTemplates],
  );

  const downloadTemplateDocx = useCallback(
    async (tpl: TemplateSuratResmi): Promise<boolean> => {
      const fileName = tpl.fileNamaAsli || `${tpl.namaTemplate}.docx`;
      if (tpl.fileDocxDataUrl) {
        return downloadFileUrl(tpl.fileDocxDataUrl, fileName);
      }
      const res = await apiService.getTemplateById(tpl.id);
      if (res.success && res.data?.fileDocxDataUrl) {
        const fetchedUrl = res.data.fileDocxDataUrl;
        setTemplates((prev) =>
          prev.map((item) => (item.id === tpl.id ? { ...item, fileDocxDataUrl: fetchedUrl, hasFileDocx: true } : item)),
        );
        return downloadFileUrl(fetchedUrl, fileName);
      }
      return false;
    },
    [],
  );

  const isAdminUser = user?.role?.trim().toUpperCase() === 'ADMIN';

  const visibleTasks = useMemo(
    () => (isAdminUser ? tasks : tasks.filter((task) => task.status !== 'DRAFT')),
    [tasks, isAdminUser],
  );

  const myTasks = useMemo(() => {
    if (!user) return [];
    return visibleTasks.filter((task) => {
      if (isPegawaiMatch(task.pengaju, user)) return true;
      return (task.pegawaiDitugaskan || []).some((peg) => isPegawaiMatch(peg, user));
    });
  }, [visibleTasks, user]);

  return (
    <PenugasanContext.Provider
      value={{
        tasks: visibleTasks,
        myTasks,
        pegawaiList,
        templates,
        isLoading,
        isSyncing,
        loadError,
        isUsingCache,
        lastUpdated,
        createTask,
        updateTaskStatus,
        updateTask,
        deleteTask,
        refreshTasks,
        refreshAll,
        addPegawai,
        updatePegawai,
        deletePegawai,
        refreshPegawai,
        saveTemplate,
        deleteTemplate,
        toggleTemplateActive,
        refreshTemplates,
        downloadTemplateDocx,
      }}
    >
      {children}
    </PenugasanContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const usePenugasan = () => {
  const context = useContext(PenugasanContext);
  if (!context) {
    throw new Error('usePenugasan must be used within a PenugasanProvider');
  }
  return context;
};
