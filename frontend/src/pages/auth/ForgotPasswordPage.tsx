import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  KeyRound,
  ShieldCheck,
} from 'lucide-react';

export const ForgotPasswordPage: React.FC = () => {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F8FAFD] px-4 py-10">
      <div className="bg-white p-6 sm:p-8 rounded-2xl shadow-[0_8px_30px_-10px_rgba(15,23,42,0.12)] border border-slate-200/80 w-full max-w-md space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-[#ECF2FF] text-[#5D87FF] flex items-center justify-center shrink-0">
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">Pemulihan Akses Akun</h1>
            <p className="text-xs text-slate-500">Reset kata sandi dikelola oleh Super Admin</p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 space-y-2 text-xs text-slate-600">
          <p className="font-bold text-slate-800 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#5D87FF]" />
            Prosedur Reset Kata Sandi
          </p>
          <p className="leading-relaxed">
            Demi keamanan sistem, pemulihan akses akun dilakukan langsung oleh <strong>Super Admin</strong>. Silakan hubungi <strong>Super Admin</strong> dengan menyebutkan <strong>Nama Lengkap</strong>, <strong>NIP</strong>, dan <strong>Username</strong> Anda untuk dilakukan reset kata sandi melalui menu <em>Kelola Akun</em>.
          </p>
        </div>

        <Link
          to="/auth/login"
          className="w-full inline-flex items-center justify-center gap-2 bg-[#5D87FF] hover:bg-[#4B74E8] text-white py-2.5 px-4 rounded-xl text-sm font-semibold transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Kembali ke Halaman Login
        </Link>
      </div>
    </div>
  );
};
