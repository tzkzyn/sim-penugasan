import React, { createContext, useState, useEffect } from 'react';
import type { Pegawai, UnitKerjaType } from '@/types';
import { apiService } from '@/api/apiService';
import { sanitizeCustomAvatar } from '@/utils/formatter';

export interface AuthContextType {
  user: Pegawai | null;
  isAuthenticated: boolean;
  login: (
    usernameOrNip: string,
    password: string,
  ) => Promise<{ success: boolean; message?: string }>;
  updateCredentials: (data: {
    username: string;
    currentPassword: string;
    newPassword: string;
  }) => Promise<{ success: boolean; message?: string }>;
  updateAvatar: (
    fotoAvatar: string,
  ) => Promise<{ success: boolean; message?: string }>;
  logout: () => void;
}

// eslint-disable-next-line react-refresh/only-export-components
export const AuthContext = createContext<AuthContextType | undefined>(undefined);

const AUTH_STORAGE_KEY = 'sim_penugasan_user';
const SESSION_EXPIRES_AT_KEY = 'sim_penugasan_session_expires_at';
export const SESSION_EXPIRED_NOTICE_KEY = 'sim_session_expired_notice';
const SESSION_DURATION_MS = 8 * 60 * 60 * 1000; // 8 jam

const VALID_ROLES = ['SUPER_ADMIN', 'ADMIN', 'APPROVAL', 'USER', 'PEGAWAI'] as const;
type ValidRole = (typeof VALID_ROLES)[number];

const VALID_UNITS: UnitKerjaType[] = ['RBI', 'Fastingkom', 'Kepeg', 'PM'];
const isValidRole = (val: unknown): val is ValidRole =>
  typeof val === 'string' && (VALID_ROLES as readonly string[]).includes(val);

const resolveAvatar = (rawAvatar?: string): string | undefined =>
  sanitizeCustomAvatar(rawAvatar);

/**
 * Menormalkan data sesi user yang tersimpan di localStorage agar role dan identitas
 * tetap konsisten dan aman dari struktur data lama/rusak.
 */
const sanitizeUserSession = (parsed: unknown): Pegawai | null => {
  if (!parsed || typeof parsed !== 'object') return null;
  const candidate = parsed as Partial<Pegawai>;
  if (!candidate.id || !candidate.nama || !isValidRole(candidate.role)) {
    return null;
  }

  const normalizedRole = candidate.role === 'PEGAWAI' ? 'USER' : candidate.role;
  const unitKerja: UnitKerjaType = VALID_UNITS.includes(candidate.unitKerja as UnitKerjaType)
    ? (candidate.unitKerja as UnitKerjaType)
    : 'RBI';

  const sanitized: Pegawai = {
    id: String(candidate.id),
    nama: String(candidate.nama),
    nip: String(candidate.nip || '-'),
    unitKerja,
    jabatan: String(candidate.jabatan || 'Pegawai'),
    pangkatGolongan: candidate.pangkatGolongan,
    telepon: candidate.telepon,
    email: candidate.email,
    fotoAvatar: resolveAvatar(candidate.fotoAvatar),
    username: candidate.username,
    role: normalizedRole,
  };
  return sanitized;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<Pegawai | null>(() => {
    try {
      const stored = localStorage.getItem(AUTH_STORAGE_KEY);
      const token = localStorage.getItem('token');
      if (stored && !token) {
        localStorage.removeItem(AUTH_STORAGE_KEY);
        localStorage.removeItem(SESSION_EXPIRES_AT_KEY);
        return null;
      }
      if (stored) {
        const expiresRaw = localStorage.getItem(SESSION_EXPIRES_AT_KEY);
        const expiresAt = expiresRaw ? Number(expiresRaw) : 0;
        if (expiresRaw && (!Number.isFinite(expiresAt) || Date.now() > expiresAt)) {
          localStorage.removeItem('token');
          localStorage.removeItem(AUTH_STORAGE_KEY);
          localStorage.removeItem(SESSION_EXPIRES_AT_KEY);
          localStorage.setItem(
            SESSION_EXPIRED_NOTICE_KEY,
            'Sesi Anda telah berakhir (lebih dari 8 jam). Silakan masuk kembali.',
          );
          return null;
        }
        const parsed: unknown = JSON.parse(stored);
        const sanitized = sanitizeUserSession(parsed);
        if (sanitized) {
          if (!expiresRaw) {
            localStorage.setItem(SESSION_EXPIRES_AT_KEY, String(Date.now() + SESSION_DURATION_MS));
          }
          return sanitized;
        }
        localStorage.removeItem(AUTH_STORAGE_KEY);
      }
    } catch {
      // ignore invalid storage
    }
    return null;
  });

  const isAuthenticated = !!user;

  const login: AuthContextType['login'] = async (usernameOrNip, password) => {
    const cleanInput = usernameOrNip.trim();
    if (!cleanInput) {
      return { success: false, message: 'Username / NIP wajib diisi.' };
    }
    if (!password.trim()) {
      return { success: false, message: 'Password wajib diisi.' };
    }

    const apiRes = await apiService.login(cleanInput, password);
    if (apiRes.success && apiRes.data?.token && apiRes.data?.user) {
      const safePegawai: Pegawai = {
        ...apiRes.data.user,
        fotoAvatar: resolveAvatar(apiRes.data.user.fotoAvatar),
      };
      delete safePegawai.password;
      setUser(safePegawai);
      localStorage.setItem('token', apiRes.data.token);
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(safePegawai));
      localStorage.setItem(SESSION_EXPIRES_AT_KEY, String(Date.now() + SESSION_DURATION_MS));
      localStorage.removeItem(SESSION_EXPIRED_NOTICE_KEY);
      return { success: true };
    }

    if (apiRes.fallback) {
      return {
        success: false,
        message: 'Server backend tidak dapat dihubungi. Pastikan server backend sedang berjalan.',
      };
    }

    return {
      success: false,
      message: apiRes.message || 'Username/NIP atau password tidak sesuai.',
    };
  };

  const updateCredentials: AuthContextType['updateCredentials'] = async ({
    username,
    currentPassword,
    newPassword,
  }) => {
    const trimmedUsername = username.trim();
    if (!trimmedUsername) return { success: false, message: 'Username wajib diisi.' };
    if (!currentPassword) return { success: false, message: 'Password lama wajib diisi.' };
    if (!newPassword || newPassword.length < 6) {
      return { success: false, message: 'Password baru minimal 6 karakter.' };
    }

    const res = await apiService.changeCredentials({
      username: trimmedUsername,
      currentPassword,
      newPassword,
    });

    if (res.success && res.data?.user) {
      const updatedUser: Pegawai = {
        ...res.data.user,
        fotoAvatar: resolveAvatar(res.data.user.fotoAvatar),
      };
      delete updatedUser.password;
      setUser(updatedUser);
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(updatedUser));
      return { success: true, message: res.data.message };
    }

    return {
      success: false,
      message: res.fallback
        ? 'Server backend tidak dapat dihubungi. Perubahan gagal disimpan.'
        : res.message || 'Gagal memperbarui username dan password.',
    };
  };

  const updateAvatar: AuthContextType['updateAvatar'] = async (fotoAvatar) => {
    if (!user) return { success: false, message: 'Sesi pengguna tidak ditemukan.' };
    const cleanAvatar = fotoAvatar.trim();
    const res = await apiService.updatePegawai(user.id, { fotoAvatar: cleanAvatar });
    if (res.success && res.data) {
      const updatedUser: Pegawai = {
        ...user,
        ...res.data,
        fotoAvatar: resolveAvatar(res.data.fotoAvatar),
      };
      delete updatedUser.password;
      setUser(updatedUser);
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(updatedUser));
      return {
        success: true,
        message: cleanAvatar
          ? 'Foto profil berhasil diperbarui.'
          : 'Foto profil berhasil dihapus.',
      };
    }
    return {
      success: false,
      message: res.fallback
        ? 'Server backend tidak dapat dihubungi. Foto profil gagal disimpan.'
        : res.message || 'Gagal memperbarui foto profil.',
    };
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem('token');
    localStorage.removeItem(AUTH_STORAGE_KEY);
    localStorage.removeItem(SESSION_EXPIRES_AT_KEY);
  };

  useEffect(() => {
    if (!user) return;
    const checkExpiry = () => {
      try {
        const expiresRaw = localStorage.getItem(SESSION_EXPIRES_AT_KEY);
        const expiresAt = expiresRaw ? Number(expiresRaw) : 0;
        if (expiresRaw && (!Number.isFinite(expiresAt) || Date.now() > expiresAt)) {
          localStorage.setItem(
            SESSION_EXPIRED_NOTICE_KEY,
            'Sesi Anda telah berakhir. Silakan masuk kembali untuk melanjutkan.',
          );
          setUser(null);
          localStorage.removeItem('token');
          localStorage.removeItem(AUTH_STORAGE_KEY);
          localStorage.removeItem(SESSION_EXPIRES_AT_KEY);
        }
      } catch {
        // ignore
      }
    };
    const timer = window.setInterval(checkExpiry, 60_000);
    return () => window.clearInterval(timer);
  }, [user]);

  useEffect(() => {
    if (user) {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    }
  }, [user]);

  return (
    <AuthContext.Provider
      value={{ user, isAuthenticated, login, updateCredentials, updateAvatar, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
};
