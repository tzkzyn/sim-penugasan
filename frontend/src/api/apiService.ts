import axios from 'axios';
import { axiosInstance } from './axiosInstance';
import { dummyAjuanSuratTugas, dummyPegawaiList } from '@/data/dummyData';
import type {
  AjuanSuratTugas,
  AppNotificationItem,
  Pegawai,
  PengajuanCuti,
  PokjaItem,
  TemplateSuratResmi,
} from '@/types';

const extractErrorInfo = (
  error: unknown,
): { isNetworkError: boolean; status?: number; message?: string } => {
  if (axios.isAxiosError(error) && error.response) {
    const data = error.response.data as { message?: string | string[] } | undefined;
    const rawMsg = data?.message;
    const message = Array.isArray(rawMsg) ? rawMsg.join(', ') : rawMsg;
    return {
      isNetworkError: false,
      status: error.response.status,
      message:
        typeof message === 'string' && message.trim()
          ? message
          : `Permintaan ditolak (${error.response.status}).`,
    };
  }
  return { isNetworkError: true };
};

const executeRequest = async <T>(
  requestFn: () => Promise<{ data: T }>,
): Promise<
  | { success: true; data: T; fallback?: undefined; status?: undefined; message?: undefined }
  | { success: false; fallback: boolean; status?: number; message?: string; data?: undefined }
> => {
  try {
    const response = await requestFn();
    return { success: true as const, data: response.data };
  } catch (error) {
    const info = extractErrorInfo(error);
    return {
      success: false as const,
      fallback: info.isNetworkError,
      status: info.status,
      message: info.message,
    };
  }
};

const executeFallbackRequest = async <T>(
  requestFn: () => Promise<{ data: T }>,
  fallbackData?: T,
): Promise<
  | { success: true; data: T; fallback?: undefined; status?: undefined; message?: undefined }
  | { success: false; fallback: true; data?: T; status?: undefined; message?: undefined }
  | { success: false; fallback: false; status?: number; message?: string; data?: undefined }
> => {
  try {
    const response = await requestFn();
    return { success: true as const, data: response.data };
  } catch (error) {
    const info = extractErrorInfo(error);
    if (!info.isNetworkError) {
      return {
        success: false as const,
        fallback: false as const,
        status: info.status,
        message: info.message,
      };
    }
    return fallbackData !== undefined
      ? { success: false as const, fallback: true as const, data: fallbackData }
      : { success: false as const, fallback: true as const };
  }
};

export const apiService = {
  // 1. Surat Tugas
  getTugas: () =>
    executeFallbackRequest(
      () => axiosInstance.get<AjuanSuratTugas[]>('/tugas'),
      dummyAjuanSuratTugas,
    ),
  createTugas: (taskData: Partial<AjuanSuratTugas>) =>
    executeRequest(() => axiosInstance.post<AjuanSuratTugas>('/tugas', taskData)),
  updateStatusTugas: (id: string, status: string) =>
    executeRequest(() =>
      axiosInstance.patch<AjuanSuratTugas>(`/tugas/${id}/status`, { status }),
    ),
  updateTugas: (id: string, taskData: Partial<AjuanSuratTugas>) =>
    executeRequest(() =>
      axiosInstance.patch<AjuanSuratTugas>(`/tugas/${id}`, taskData),
    ),
  deleteTugas: (id: string) =>
    executeRequest(() => axiosInstance.delete(`/tugas/${id}`)),

  // 3. Pegawai (PostgreSQL CRUD)
  getPegawai: () =>
    executeFallbackRequest(
      () => axiosInstance.get<Pegawai[]>('/pegawai'),
      dummyPegawaiList,
    ),
  createPegawai: (pegawaiData: Partial<Pegawai>) =>
    executeRequest(() => axiosInstance.post<Pegawai>('/pegawai', pegawaiData)),
  updatePegawai: (id: string, pegawaiData: Partial<Pegawai>) =>
    executeRequest(() => axiosInstance.patch<Pegawai>(`/pegawai/${id}`, pegawaiData)),
  deletePegawai: (id: string) =>
    executeRequest(() => axiosInstance.delete<Pegawai>(`/pegawai/${id}`)),

  // 4. Template Surat Resmi (PostgreSQL CRUD)
  getTemplates: () =>
    executeFallbackRequest(() => axiosInstance.get<TemplateSuratResmi[]>('/templates')),
  getTemplateById: (id: string) =>
    executeFallbackRequest(() =>
      axiosInstance.get<TemplateSuratResmi>(`/templates/${id}`),
    ),
  createTemplate: (templateData: Partial<TemplateSuratResmi>) =>
    executeRequest(() =>
      axiosInstance.post<TemplateSuratResmi>('/templates', templateData),
    ),
  updateTemplate: (id: string, templateData: Partial<TemplateSuratResmi>) =>
    executeRequest(() =>
      axiosInstance.patch<TemplateSuratResmi>(`/templates/${id}`, templateData),
    ),
  deleteTemplate: (id: string) =>
    executeRequest(() =>
      axiosInstance.delete<TemplateSuratResmi>(`/templates/${id}`),
    ),

  // 5. Pengajuan Cuti (PostgreSQL CRUD)
  getCuti: () =>
    executeFallbackRequest(() => axiosInstance.get<PengajuanCuti[]>('/cuti')),
  createCuti: (cutiData: Partial<PengajuanCuti>) =>
    executeRequest(() => axiosInstance.post<PengajuanCuti>('/cuti', cutiData)),
  updateCuti: (id: string, cutiData: Partial<PengajuanCuti>) =>
    executeRequest(() =>
      axiosInstance.patch<PengajuanCuti>(`/cuti/${id}`, cutiData),
    ),
  deleteCuti: (id: string) =>
    executeRequest(() => axiosInstance.delete<PengajuanCuti>(`/cuti/${id}`)),

  // 6. Master Pokja (PostgreSQL CRUD)
  getPokja: () =>
    executeFallbackRequest(() => axiosInstance.get<PokjaItem[]>('/pokja')),
  createPokja: (pokjaData: { kode: string; nama: string; id?: string }) =>
    executeRequest(() => axiosInstance.post<PokjaItem>('/pokja', pokjaData)),
  updatePokja: (id: string, pokjaData: { kode?: string; nama?: string }) =>
    executeRequest(() =>
      axiosInstance.patch<PokjaItem>(`/pokja/${id}`, pokjaData),
    ),
  deletePokja: (id: string) =>
    executeRequest(() => axiosInstance.delete<PokjaItem>(`/pokja/${id}`)),

  // 7. Notifikasi (PostgreSQL CRUD)
  getNotifikasi: (role: string) =>
    executeFallbackRequest(() =>
      axiosInstance.get<AppNotificationItem[]>('/notifikasi', {
        params: { role },
      }),
    ),
  updateNotifikasi: (id: string, unread: boolean) =>
    executeRequest(() =>
      axiosInstance.patch<AppNotificationItem>(`/notifikasi/${id}`, { unread }),
    ),
  markAllNotifikasiRead: (role: string) =>
    executeRequest(() =>
      axiosInstance.patch<{ ok: boolean }>('/notifikasi/mark-all-read', null, {
        params: { role },
      }),
    ),
  deleteNotifikasi: (id: string) =>
    executeRequest(() => axiosInstance.delete<{ ok: boolean }>(`/notifikasi/${id}`)),
  clearNotifikasi: (role: string) =>
    executeRequest(() =>
      axiosInstance.delete<{ ok: boolean }>('/notifikasi', { params: { role } }),
    ),

  // 8. Auth Login & Kredensial
  login: (identifier: string, password: string) =>
    executeRequest(() =>
      axiosInstance.post<{
        message: string;
        token: string;
        user: Pegawai;
      }>('/auth/login', { identifier, password }),
    ),
  changeCredentials: (data: {
    username: string;
    currentPassword: string;
    newPassword: string;
  }) =>
    executeRequest(() =>
      axiosInstance.post<{
        success: boolean;
        message: string;
        user: Pegawai;
      }>('/auth/change-credentials', data),
    ),
};
