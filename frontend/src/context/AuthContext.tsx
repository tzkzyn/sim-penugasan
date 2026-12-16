import React, { createContext, useState, useEffect, useRef } from 'react';
import type { Pegawai, UnitKerjaType } from '@/types';
import { apiService } from '@/api/apiService';
import {
  AUTH_STORAGE_KEY,
  clearStoredSession,
  SESSION_EXPIRES_AT_KEY,
  SESSION_EXPIRED_NOTICE_KEY,
} from '@/utils/clientSession';
import { sanitizeCustomAvatar } from '@/utils/formatter';

export interface AuthContextType {
  user: Pegawai | null;
  isAuthenticated: boolean;
  login: (
    usernameOrNip: string,
    password: string,
    captcha?: { id: string; answer: string },
  ) => Promise<{ success: boolean; message?: string }>;
  updateCredentials: (data: {
    username: string;
    currentPassword: string;
    newPassword: string;
  }) => Promise<{ success: boolean; message?: string }>;
  updateAvatar: (
    fotoAvatar: string,
  ) => Promise<{ success: boolean; message?: string }>;
  logout: () => Promise<void>;
}

// eslint-disable-next-line react-refresh/only-export-components
export const AuthContext = createContext<AuthContextType | undefined>(undefined);

const SESSION_DURATION_MS = 8 * 60 * 60 * 1000; // 8 jam

const VALID_ROLES = ['SUPER_ADMIN', 'ADMIN'] as const;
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

  const normalizedRole = candidate.role;
  const unitKerja: UnitKerjaType = VALID_UNITS.includes(candidate.unitKerja as UnitKerjaType)
    ? (candidate.unitKerja as UnitKerjaType)
    : 'RBI';

  const sanitized: Pegawai = {
    id: String(candidate.id),
    nama: String(candidate.nama),
    nip: String(candidate.nip || '-'),
    unitKerja,
    jabatan: String(candidate.jabatan || 'Pegawai'),
    pangkat: typeof candidate.pangkat === 'string' ? candidate.pangkat : undefined,
    golongan: typeof candidate.golongan === 'string' ? candidate.golongan : undefined,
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
      if (!stored) return null;
      const expiresRaw = localStorage.getItem(SESSION_EXPIRES_AT_KEY);
      const expiresAt = expiresRaw ? Number(expiresRaw) : 0;
      if (expiresRaw && (!Number.isFinite(expiresAt) || Date.now() > expiresAt)) {
        clearStoredSession();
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
    } catch {
      // ignore invalid storage
    }
    return null;
  });
  const initialUserRef = useRef(user);

  const isAuthenticated = !!user;

  useEffect(() => {
    if (!initialUserRef.current) return;
    let cancelled = false;
    void (async () => {
      const res = await apiService.me();
      if (cancelled) return;
      if (res.success) {
        const sanitized = sanitizeUserSession(res.data.user);
        if (sanitized) {
          setUser((prev) =>
            prev
              ? {
                  ...prev,
                  id: sanitized.id,
                  nama: sanitized.nama,
                  role: sanitized.role,
                  username: sanitized.username,
                }
              : sanitized,
          );
        } else {
          clearStoredSession();
          setUser(null);
        }
        return;
      }
      if (!res.fallback && res.status === 401) {
        clearStoredSession();
        setUser(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const login: AuthContextType['login'] = async (
    usernameOrNip,
    password,
    captcha,
  ) => {
    const cleanInput = usernameOrNip.trim();
    if (!cleanInput) {
      return { success: false, message: 'Username / NIP wajib diisi.' };
    }
    if (!password.trim()) {
      return { success: false, message: 'Password wajib diisi.' };
    }

    const apiRes = await apiService.login(cleanInput, password, captcha);
    if (apiRes.success && apiRes.data?.user) {
      const safePegawai: Pegawai = {
        ...apiRes.data.user,
      };
      delete safePegawai.password;
      setUser(safePegawai);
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
    if (!newPassword || newPassword.length < 8 || !/[a-zA-Z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      return {
        success: false,
        message: 'Password baru minimal 8 karakter dan harus mengandung kombinasi huruf dan angka.',
      };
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

  const logout = async () => {
    try {
      await apiService.logout();
    } finally {
      setUser(null);
      clearStoredSession();
    }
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
          clearStoredSession();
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
