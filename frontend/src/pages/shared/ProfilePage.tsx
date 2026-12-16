import { useState, type FormEvent } from 'react';
import { CheckCircle2, Eye, EyeOff, Save, UserRound } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { PegawaiAvatar } from '@/components/ui/PegawaiAvatar';

export const ProfilePage = () => {
  const { user, updateCredentials } = useAuth();
  const [username, setUsername] = useState(user?.username || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  if (!user) return null;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setMessage(null);
    setIsSaving(true);
    const result = await updateCredentials({ username, currentPassword, newPassword });
    setIsSaving(false);
    setMessage({
      type: result.success ? 'success' : 'error',
      text: result.message || 'Perubahan tidak dapat disimpan.',
    });
    if (result.success) {
      setCurrentPassword('');
      setNewPassword('');
    }
  };

  const renderPasswordField = (
    label: string,
    value: string,
    onChange: (value: string) => void,
    visible: boolean,
    setVisible: (visible: boolean) => void,
    placeholder: string,
  ) => (
    <div>
      <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
        {label}
      </label>
      <div className="relative">
        <input
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 pr-11 text-sm text-slate-800 outline-none focus:border-[#5D87FF] focus:bg-white focus:ring-2 focus:ring-[#5D87FF]/15"
        />
        <button
          type="button"
          onClick={() => setVisible(!visible)}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
          aria-label={visible ? 'Sembunyikan password' : 'Tampilkan password'}
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );

  return (
    <div className="p-2 sm:p-4 max-w-4xl mx-auto space-y-5">
      <div className="flex items-center gap-2.5 px-1 pt-1">
        <div className="w-8 h-8 rounded-full bg-[#ECF2FF] text-[#5D87FF] flex items-center justify-center shrink-0">
          <UserRound className="w-4 h-4" />
        </div>
        <div>
          <h1 className="text-lg font-bold text-slate-900 tracking-tight">Profil & Akun Saya</h1>
          <p className="text-xs text-slate-500">
            Informasi identitas akun dan pembaruan username/password ke database.
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-100 bg-white p-6 shadow-[0_6px_24px_-6px_rgba(30,64,175,0.08)] space-y-6">
        <div className="flex items-center gap-4 pb-5 border-b border-slate-100">
          <PegawaiAvatar
            nama={user.nama}
            className="h-16 w-16 border border-slate-200 shadow-xs"
            textClassName="text-lg"
          />
          <div>
            <p className="text-base font-bold text-slate-800">{user.nama}</p>
            <p className="text-xs text-slate-500 mt-0.5">{user.jabatan}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl bg-[#F8FAFD] border border-slate-100 p-4 text-sm">
          <div>
            <p className="text-xs font-semibold text-slate-400">Nama Lengkap</p>
            <p className="font-bold text-slate-800 mt-0.5">{user.nama}</p>
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-400">NIP</p>
            <p className="font-mono font-semibold text-slate-700 mt-0.5">{user.nip}</p>
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-400">Golongan / Pangkat</p>
            <p className="font-semibold text-slate-700 mt-0.5">
              {[user.golongan, user.pangkat].filter(Boolean).join(' • ') || '-'}
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-400">Level Akses</p>
            <p className="font-semibold text-slate-700 mt-0.5">
              {user.role || 'ADMIN'}
            </p>
          </div>
        </div>

        <form onSubmit={submit} className="space-y-4">
          {message && (
            <div
              className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-semibold ${
                message.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-rose-200 bg-rose-50 text-rose-700'
              }`}
            >
              {message.type === 'success' && <CheckCircle2 className="h-4 w-4 shrink-0" />}
              <span>{message.text}</span>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
              Username
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Masukkan username"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-[#5D87FF] focus:bg-white focus:ring-2 focus:ring-[#5D87FF]/15"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {renderPasswordField(
              'Password Lama',
              currentPassword,
              setCurrentPassword,
              showCurrentPassword,
              setShowCurrentPassword,
              'Masukkan password saat ini',
            )}
            {renderPasswordField(
              'Password Baru',
              newPassword,
              setNewPassword,
              showNewPassword,
              setShowNewPassword,
              'Minimal 8 karakter, kombinasi huruf dan angka',
            )}
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-2 rounded-xl bg-[#5D87FF] px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#4A75F2] disabled:opacity-60 transition cursor-pointer"
            >
              <Save className="h-4 w-4" />
              {isSaving ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

