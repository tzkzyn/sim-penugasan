import axios from 'axios';
import { axiosInstance } from './axiosInstance';
import type {
  AjuanSuratTugas,
  AppNotificationItem,
  Pegawai,
  PokjaItem,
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
    executeFallbackRequest(() => axiosInstance.get<AjuanSuratTugas[]>('/tugas')),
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
    executeFallbackRequest(() => axiosInstance.get<Pegawai[]>('/pegawai')),
  createPegawai: (pegawaiData: Partial<Pegawai>) =>
    executeRequest(() => axiosInstance.post<Pegawai>('/pegawai', pegawaiData)),
  createPegawaiBulk: (items: (Partial<Pegawai> & { rowNumber?: number })[]) =>
    executeRequest(() =>
      axiosInstance.post<{
        inserted: Pegawai[];
        skipped: { row: number; nama: string; nip: string; reason: string }[];
      }>('/pegawai/bulk', { items }),
    ),
  updatePegawai: (id: string, pegawaiData: Partial<Pegawai>) =>
    executeRequest(() => axiosInstance.patch<Pegawai>(`/pegawai/${id}`, pegawaiData)),
  deletePegawai: (id: string) =>
    executeRequest(() => axiosInstance.delete<Pegawai>(`/pegawai/${id}`)),

  // 4. Master Pokja (PostgreSQL CRUD)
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
  getCaptcha: () =>
    executeRequest(() =>
      axiosInstance.get<{
        id: string;
        image: string;
        expiresIn: number;
      }>('/auth/captcha'),
    ),
  login: (
    identifier: string,
    password: string,
    captcha?: { id: string; answer: string },
  ) =>
    executeRequest(() =>
      axiosInstance.post<{
        message: string;
        user: Pegawai;
      }>('/auth/login', {
        identifier,
        password,
        captchaId: captcha?.id,
        captchaAnswer: captcha?.answer,
      }),
    ),
  me: () =>
    executeRequest(() =>
      axiosInstance.get<{
        user: Pegawai;
      }>('/auth/me'),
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
  logout: () => executeRequest(() => axiosInstance.post('/auth/logout')),
  logAuditEvent: (action: string, detail?: string) =>
    executeRequest(() =>
      axiosInstance.post<{ success: boolean }>('/audit-log/event', {
        action,
        detail,
      }),
    ),
};
