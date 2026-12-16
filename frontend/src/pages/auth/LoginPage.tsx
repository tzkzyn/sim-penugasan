import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { SESSION_EXPIRED_NOTICE_KEY } from '@/utils/clientSession';
import { Captcha } from '@/components/ui/captcha';
import {
  User,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  KeyRound,
  ShieldAlert,
} from 'lucide-react';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { login, isAuthenticated } = useAuth();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [userCaptcha, setUserCaptcha] = useState('');
  const [captchaId, setCaptchaId] = useState('');
  const [captchaVersion, setCaptchaVersion] = useState(0);
  const [showPassword, setShowPassword] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(() => {
    try {
      const notice = localStorage.getItem(SESSION_EXPIRED_NOTICE_KEY);
      if (notice) {
        localStorage.removeItem(SESSION_EXPIRED_NOTICE_KEY);
        return notice;
      }
    } catch {
      // ignore
    }
    return null;
  });
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const LOGIN_LOCK_KEY = 'sim_login_lock_state';
  const MAX_LOGIN_ATTEMPTS = 5;
  const LOCK_DURATION_MS = 30_000;

  const [failedAttempts, setFailedAttempts] = useState<number>(() => {
    try {
      const raw = localStorage.getItem(LOGIN_LOCK_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { attempts?: number };
        return typeof parsed.attempts === 'number' ? parsed.attempts : 0;
      }
    } catch {
      // ignore
    }
    return 0;
  });

  const [lockUntil, setLockUntil] = useState<number>(() => {
    try {
      const raw = localStorage.getItem(LOGIN_LOCK_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { lockUntil?: number };
        if (typeof parsed.lockUntil === 'number' && parsed.lockUntil > Date.now()) {
          return parsed.lockUntil;
        }
      }
    } catch {
      // ignore
    }
    return 0;
  });

  const [cooldownSeconds, setCooldownSeconds] = useState<number>(() =>
    lockUntil > Date.now() ? Math.ceil((lockUntil - Date.now()) / 1000) : 0
  );

  useEffect(() => {
    if (!lockUntil) return;
    const timer = window.setInterval(() => {
      const remaining = Math.ceil((lockUntil - Date.now()) / 1000);
      if (remaining <= 0) {
        setCooldownSeconds(0);
        setLockUntil(0);
        setFailedAttempts(0);
        try {
          localStorage.removeItem(LOGIN_LOCK_KEY);
        } catch {
          // ignore
        }
      } else {
        setCooldownSeconds(remaining);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockUntil]);

  // If already authenticated, allow instant navigation
  useEffect(() => {
    if (isAuthenticated && !successMsg) {
      // do not auto redirect immediately if user just reached page to re-login, but can navigate
    }
  }, [isAuthenticated, successMsg]);

  const recordFailedAttempt = () => {
    const nextAttempts = failedAttempts + 1;
    setFailedAttempts(nextAttempts);
    if (nextAttempts >= MAX_LOGIN_ATTEMPTS) {
      const nextLockUntil = Date.now() + LOCK_DURATION_MS;
      setLockUntil(nextLockUntil);
      setCooldownSeconds(Math.ceil(LOCK_DURATION_MS / 1000));
      try {
        localStorage.setItem(
          LOGIN_LOCK_KEY,
          JSON.stringify({ attempts: nextAttempts, lockUntil: nextLockUntil })
        );
      } catch {
        // ignore
      }
      return true;
    }
    try {
      localStorage.setItem(
        LOGIN_LOCK_KEY,
        JSON.stringify({ attempts: nextAttempts, lockUntil: 0 })
      );
    } catch {
      // ignore
    }
    return false;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (cooldownSeconds > 0) {
      setErrorMsg(`Terlalu banyak percobaan gagal. Silakan tunggu ${cooldownSeconds} detik.`);
      return;
    }

    // 1. Validasi Input dasar
    if (!username.trim()) {
      setErrorMsg('Silakan masukkan Username atau NIP Anda.');
      return;
    }
    if (!password.trim()) {
      setErrorMsg('Silakan masukkan Password Anda.');
      return;
    }
    if (!captchaId) {
      setErrorMsg('CAPTCHA belum siap. Tunggu sebentar atau muat ulang CAPTCHA.');
      return;
    }
    if (!userCaptcha.trim()) {
      setErrorMsg('Silakan masukkan kode CAPTCHA keamanan.');
      return;
    }

    // 2. Proses Login dengan validasi CAPTCHA di server
    setIsLoading(true);
    void (async () => {
      const res = await login(username, password, {
        id: captchaId,
        answer: userCaptcha.trim(),
      });
      setIsLoading(false);

      if (res.success) {
        setFailedAttempts(0);
        setLockUntil(0);
        try {
          localStorage.removeItem(LOGIN_LOCK_KEY);
        } catch {
          // ignore
        }
        setSuccessMsg('Otentikasi Berhasil! Mengalihkan ke Dashboard...');
        setTimeout(() => {
          navigate('/');
        }, 700);
      } else {
        const locked = recordFailedAttempt();
        setUserCaptcha('');
        setCaptchaVersion((value) => value + 1);
        setErrorMsg(
          locked
            ? 'Terlalu banyak percobaan gagal (5x). Login dikunci sementara 30 detik. Jika lupa password, klik "Lupa password?".'
            : res.message || 'Gagal login. Periksa kembali kredensial Anda.'
        );
      }
    })();
  };


  return (
    <div className="min-h-screen w-full bg-white flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-[390px] pt-10">
        {/* Kartu Login Simpel dengan Logo Bulat di Atas */}
        <div className="relative rounded-3xl bg-[#F5F7FB] border border-slate-200/80 px-6 pb-7 pt-14 shadow-[0_18px_45px_-15px_rgba(44,61,143,0.16)]">
          {/* Avatar / Logo SIM Penugasan di Tengah Atas */}
          <div className="absolute -top-11 left-1/2 -translate-x-1/2 flex h-22 w-22 items-center justify-center rounded-full bg-[#2C3D8F] p-1.5 shadow-lg ring-4 ring-white">
            <div className="flex h-full w-full items-center justify-center rounded-full bg-white p-2.5">
              <img
                src={`${import.meta.env.BASE_URL}images/logos/logo-icon.png`}
                alt="Logo SIM Penugasan"
                className="h-full w-full object-contain"
              />
            </div>
          </div>

          <div className="text-center mb-5">
            <h1 className="text-lg font-extrabold tracking-tight text-[#2C3D8F]">
              SIM Penugasan
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Silakan masuk ke akun Anda
            </p>
          </div>

          {/* Banner Messages */}
          {errorMsg && (
            <div className="mb-4 flex items-start gap-2.5 p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-2xl">
              <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="mb-4 flex items-center gap-2.5 p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs rounded-2xl font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {/* Field Username (Ikon kotak di kiri seperti contoh) */}
            <div className="flex items-stretch overflow-hidden rounded-xl border border-slate-200 bg-white focus-within:border-[#5A81FA] focus-within:ring-2 focus-within:ring-[#5A81FA]/20 transition">
              <div className="flex w-11 shrink-0 items-center justify-center bg-[#2C3D8F] text-white">
                <User className="w-4 h-4" />
              </div>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Username atau NIP"
                aria-label="Username atau NIP"
                className="w-full px-3.5 py-2.5 text-sm text-slate-800 placeholder-slate-400 bg-transparent focus:outline-none"
              />
            </div>

            {/* Field Password (Ikon kotak di kiri seperti contoh) */}
            <div className="flex items-stretch overflow-hidden rounded-xl border border-slate-200 bg-white focus-within:border-[#5A81FA] focus-within:ring-2 focus-within:ring-[#5A81FA]/20 transition">
              <div className="flex w-11 shrink-0 items-center justify-center bg-[#2C3D8F] text-white">
                <Lock className="w-4 h-4" />
              </div>
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                aria-label="Password"
                className="w-full px-3.5 py-2.5 text-sm text-slate-800 placeholder-slate-400 bg-transparent focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                className="px-3 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            <div className="flex items-center justify-end">
              <Link
                to="/auth/forgot-password"
                className="text-xs font-semibold text-[#5A81FA] hover:text-[#2C3D8F] hover:underline transition-colors"
              >
                Lupa password?
              </Link>
            </div>

            {/* Field CAPTCHA Security */}
            <div className="pt-2 border-t border-slate-200/70">
              <div className="flex items-center justify-between mb-2">
                <label className="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5 text-[#5A81FA]" />
                  Verifikasi Keamanan
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2.5 items-center">
                <Captcha key={captchaVersion} onCaptchaChange={setCaptchaId} />

                <input
                  type="text"
                  value={userCaptcha}
                  onChange={(e) => setUserCaptcha(e.target.value)}
                  placeholder="Ketik kode"
                  aria-label="Kode CAPTCHA"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#5A81FA] focus:ring-2 focus:ring-[#5A81FA]/20 uppercase font-mono tracking-wider text-center transition-all"
                  maxLength={5}
                />
              </div>
            </div>

            {/* Tombol Submit */}
            <button
              type="submit"
              disabled={isLoading || cooldownSeconds > 0}
              className="w-full mt-2 py-3 px-4 bg-[#2C3D8F] hover:bg-[#1f2d6e] text-white font-bold text-sm tracking-wider uppercase rounded-2xl shadow-md shadow-[#2C3D8F]/20 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isLoading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Memverifikasi...</span>
                </>
              ) : cooldownSeconds > 0 ? (
                <>
                  <Lock className="w-4 h-4" />
                  <span>Tunggu {cooldownSeconds} detik</span>
                </>
              ) : (
                <>
                  <KeyRound className="w-4 h-4" />
                  <span>Login</span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
