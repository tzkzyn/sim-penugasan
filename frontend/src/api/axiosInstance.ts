import axios from 'axios';

export const axiosInstance = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3001/api', // Server NestJS
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Opsional: Interceptor untuk mengirimkan token JWT jika nanti menggunakan Auth
axiosInstance.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

axiosInstance.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      const reqUrl = String(error.config?.url || '');
      const isAuthAction =
        reqUrl.includes('/auth/login') ||
        reqUrl.includes('/auth/change-credentials');
      if (
        !isAuthAction &&
        typeof window !== 'undefined' &&
        localStorage.getItem('token')
      ) {
        localStorage.removeItem('token');
        localStorage.removeItem('sim_penugasan_user');
        localStorage.removeItem('sim_penugasan_session_expires_at');
        localStorage.setItem(
          'sim_session_expired_notice',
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