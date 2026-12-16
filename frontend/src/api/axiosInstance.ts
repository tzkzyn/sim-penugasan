import axios from 'axios';
import {
  AUTH_STORAGE_KEY,
  clearStoredSession,
  SESSION_EXPIRED_NOTICE_KEY,
} from '@/utils/clientSession';

export const axiosInstance = axios.create({
  baseURL: import.meta.env?.VITE_API_URL || '/api', // Server NestJS
  timeout: 10000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

axiosInstance.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      const reqUrl = String(error.config?.url || '');
      const isAuthAction =
        reqUrl.includes('/auth/login') ||
        reqUrl.includes('/auth/logout') ||
        reqUrl.includes('/auth/change-credentials');
      if (
        !isAuthAction &&
        typeof window !== 'undefined' &&
        localStorage.getItem(AUTH_STORAGE_KEY)
      ) {
        clearStoredSession();
        localStorage.setItem(
          SESSION_EXPIRED_NOTICE_KEY,
          'Sesi Anda telah berakhir atau tidak valid. Silakan masuk kembali.',
        );
        if (!window.location.pathname.endsWith('/auth/login')) {
          const base = import.meta.env.BASE_URL.endsWith('/')
            ? import.meta.env.BASE_URL
            : `${import.meta.env.BASE_URL}/`;
          window.location.replace(`${base}auth/login`);
        }
      }
    }
    return Promise.reject(error);
  },
);