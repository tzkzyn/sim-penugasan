import { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  KeyRound,
  UserCog,
  Trash2,
  X,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { usePenugasan } from '@/context/PenugasanContext';
import { useAuth } from '@/hooks/useAuth';
import { deriveUsernameFromEmail, getRoleBadgeClass } from '@/utils/formatter';
import type { Pegawai } from '@/types';

type PegawaiRole = NonNullable<Pegawai['role']>;

export const AkunPage = () => {
  const { user } = useAuth();
  const { pegawaiList, updatePegawai } = usePenugasan();

  const [searchTerm, setSearchTerm] = useState('');
  const [banner, setBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Modal States
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [isRoleModalOpen, setIsRoleModalOpen] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<Pegawai | null>(null);

  // Selected Account State
  const [selectedPegawaiId, setSelectedPegawaiId] = useState<string | null>(null);

  // Form States
  const [newAkun, setNewAkun] = useState<{
    pegawaiId: string;
    username: string;
    role: 'ADMIN' | 'SUPER_ADMIN';
    password: string;
  }>({
    pegawaiId: '',
    username: '',
    role: 'ADMIN',
    password: '',
  });
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<PegawaiRole>('ADMIN');
  const [modalError, setModalError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const pegawaiTanpaAkun = useMemo(
    () => pegawaiList.filter((p) => p.role !== 'ADMIN' && p.role !== 'SUPER_ADMIN'),
    [pegawaiList],
  );

  const selectedPegawaiForAkun = useMemo(
    () => pegawaiTanpaAkun.find((p) => p.id === newAkun.pegawaiId) || null,
    [pegawaiTanpaAkun, newAkun.pegawaiId],
  );

  const activeAccountList = useMemo(
    () => pegawaiList.filter((p) => p.role === 'ADMIN' || p.role === 'SUPER_ADMIN'),
    [pegawaiList],
  );

  const superAdminCount = useMemo(
    () => activeAccountList.filter((p) => p.role === 'SUPER_ADMIN').length,
    [activeAccountList],
  );

  const filteredPegawai = activeAccountList.filter((p) => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    return (
      p.nama.toLowerCase().includes(q) ||
      p.nip.toLowerCase().includes(q) ||
      (p.username || '').toLowerCase().includes(q) ||
      (p.email || '').toLowerCase().includes(q)
    );
  });

  // --- Handlers ---
  const handleSelectPegawai = (pegawaiId: string) => {
    const found = pegawaiTanpaAkun.find((p) => p.id === pegawaiId);
    const defaultUsername = found
      ? found.username ||
        deriveUsernameFromEmail(found.email) ||
        found.nama.trim().toLowerCase().replace(/[^a-z0-9]+/g, '.')
      : '';
    setNewAkun((prev) => ({
      ...prev,
      pegawaiId,
      username: defaultUsername,
    }));
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setBanner(null);
    setModalError(null);

    if (!newAkun.pegawaiId) {
      setModalError('Silakan pilih pegawai dari daftar terlebih dahulu.');
      return;
    }

    const cleanUsername = newAkun.username.trim().toLowerCase();
    if (!cleanUsername) {
      setModalError('Username wajib diisi.');
      return;
    }

    const cleanPassword = newAkun.password.trim();
    if (cleanPassword.length < 8 || !/[a-zA-Z]/.test(cleanPassword) || !/[0-9]/.test(cleanPassword)) {
      setModalError('Password awal minimal 8 karakter dan harus mengandung huruf dan angka.');
      return;
    }

    setIsSubmitting(true);
    const res = await updatePegawai(newAkun.pegawaiId, {
      username: cleanUsername,
      password: cleanPassword,
      role: newAkun.role,
    });
    setIsSubmitting(false);

    if (!res.success) {
      setModalError(res.message || 'Gagal mengaktifkan akun pegawai.');
      return;
    }

    setBanner({
      type: 'success',
      text: `Akun login "${res.data?.nama || ''}" (${cleanUsername}) berhasil dibuat dengan role ${newAkun.role}.`,
    });
    setIsAddModalOpen(false);
    setNewAkun({
      pegawaiId: '',
      username: '',
      role: 'ADMIN',
      password: '',
    });
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPegawaiId || isSubmitting) return;
    setBanner(null);
    setModalError(null);

    const cleanNewPwd = newPassword.trim();
    if (cleanNewPwd.length < 8 || !/[a-zA-Z]/.test(cleanNewPwd) || !/[0-9]/.test(cleanNewPwd)) {
      setModalError('Password baru minimal 8 karakter dan harus mengandung huruf dan angka.');
      return;
    }

    setIsSubmitting(true);
    const res = await updatePegawai(selectedPegawaiId, {
      password: newPassword.trim(),
    });
    setIsSubmitting(false);

    if (!res.success) {
      setModalError(res.message || 'Gagal mereset password.');
      return;
    }

    setBanner({
      type: 'success',
      text: `Password akun "${res.data?.nama || ''}" berhasil diperbarui di database.`,
    });
    setIsResetModalOpen(false);
    setNewPassword('');
  };

  const handleRoleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPegawaiId || isSubmitting) return;
    setBanner(null);
    setModalError(null);

    setIsSubmitting(true);
    const res = await updatePegawai(selectedPegawaiId, { role: newRole });
    setIsSubmitting(false);

    if (!res.success) {
      setModalError(res.message || 'Gagal memperbarui role akun.');
      return;
    }

    setBanner({
      type: 'success',
      text: `Role "${res.data?.nama || ''}" berhasil diubah menjadi ${newRole}.`,
    });
    setIsRoleModalOpen(false);
  };

  const handleRevokeAccess = async () => {
    if (!revokeTarget || isSubmitting) return;
    setBanner(null);
    setModalError(null);

    setIsSubmitting(true);
    const res = await updatePegawai(revokeTarget.id, { role: 'PEGAWAI' });
    setIsSubmitting(false);

    if (!res.success) {
      setModalError(res.message || 'Gagal mencabut akses akun.');
      return;
    }

    setBanner({
      type: 'success',
      text: `Akses akun "${revokeTarget.nama}" berhasil dihapus. Data pegawai tetap tersimpan untuk pengisian penugasan.`,
    });
    setRevokeTarget(null);
  };

  const openResetModal = (id: string) => {
    setSelectedPegawaiId(id);
    setNewPassword('');
    setModalError(null);
    setIsResetModalOpen(true);
  };

  const openRoleModal = (pegawai: Pegawai) => {
    setSelectedPegawaiId(pegawai.id);
    setNewRole(pegawai.role === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : 'ADMIN');
    setModalError(null);
    setIsRoleModalOpen(true);
  };

  return (
    <div className="p-2 sm:p-4 max-w-7xl mx-auto space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold text-slate-900 tracking-tight">Kelola Akun</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Pilih pegawai untuk diberikan akses akun Admin atau Super Admin, serta kelola role dan kata sandi.
          </p>
        </div>
        <button
          onClick={() => {
            setModalError(null);
            setNewAkun({
              pegawaiId: '',
              username: '',
              role: 'ADMIN',
              password: '',
            });
            setIsAddModalOpen(true);
          }}
          className="flex items-center justify-center gap-2 bg-[#5D87FF] hover:bg-[#4B74E8] text-white px-4 py-2 rounded-xl text-sm font-semibold shadow-sm transition-all cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Buat Akun Baru
        </button>
      </div>

      {banner && (
        <div
          className={`flex items-center gap-3 rounded-2xl border p-4 text-sm font-semibold ${
            banner.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {banner.type === 'success' ? (
            <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="h-5 w-5 text-rose-600 shrink-0" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-slate-50/50">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari nama, NIP, atau username..."
              className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 bg-white transition-all shadow-sm"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-5 py-3.5 font-semibold">Nama Lengkap</th>
                <th className="px-5 py-3.5 font-semibold">NIP</th>
                <th className="px-5 py-3.5 font-semibold">Username</th>
                <th className="px-5 py-3.5 font-semibold">Password</th>
                <th className="px-5 py-3.5 font-semibold">Level Akun</th>
                <th className="px-5 py-3.5 font-semibold text-center w-64">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredPegawai.map((pegawai) => {
                const username = pegawai.username || deriveUsernameFromEmail(pegawai.email) || '-';
                const isLastSuperAdmin = pegawai.role === 'SUPER_ADMIN' && superAdminCount <= 1;
                const isCurrentUser = pegawai.id === user?.id;
                const isProtected = isLastSuperAdmin || isCurrentUser;
                const protectedReason = isLastSuperAdmin
                  ? 'Minimal harus ada 1 Super Admin aktif. Jadikan pegawai lain sebagai Super Admin terlebih dahulu untuk mengganti.'
                  : 'Tidak dapat mengubah role atau menghapus akses akun yang sedang digunakan.';
                return (
                  <tr key={pegawai.id} className="hover:bg-slate-50/80 transition-colors group">
                    <td className="px-5 py-3.5 font-medium text-slate-800">{pegawai.nama}</td>
                    <td className="px-5 py-3.5 text-slate-600 font-mono text-[13px]">{pegawai.nip}</td>
                    <td className="px-5 py-3.5 text-slate-600 font-mono text-[13px]">{username}</td>
                    <td className="px-5 py-3.5 text-slate-400 font-mono text-[13px]">••••••••</td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-bold uppercase tracking-wider border ${getRoleBadgeClass(pegawai.role)}`}
                      >
                        {pegawai.role || 'ADMIN'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          onClick={() => openRoleModal(pegawai)}
                          disabled={isProtected}
                          title={isProtected ? protectedReason : 'Ubah Role'}
                          className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold border rounded-lg transition-colors shadow-sm whitespace-nowrap ${
                            isProtected
                              ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                              : 'bg-white border-blue-200 text-blue-700 hover:bg-blue-50 cursor-pointer'
                          }`}
                        >
                          <UserCog className="w-3.5 h-3.5 shrink-0" />
                          Ubah Role
                        </button>
                        <button
                          onClick={() => openResetModal(pegawai.id)}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white border border-amber-200 text-amber-700 hover:bg-amber-50 rounded-lg transition-colors shadow-sm whitespace-nowrap cursor-pointer"
                        >
                          <KeyRound className="w-3.5 h-3.5 shrink-0" />
                          Reset Pwd
                        </button>
                        <button
                          onClick={() => {
                            setModalError(null);
                            setRevokeTarget(pegawai);
                          }}
                          disabled={isProtected}
                          title={
                            isProtected
                              ? protectedReason
                              : 'Hapus akses login (tetap simpan sebagai pegawai)'
                          }
                          className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold border rounded-lg transition-colors shadow-sm whitespace-nowrap ${
                            isProtected
                              ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                              : 'bg-white border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer'
                          }`}
                        >
                          <Trash2 className="w-3.5 h-3.5 shrink-0" />
                          Hapus
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredPegawai.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                    Belum ada data pegawai / akun yang cocok.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL: Buat Akun dari Data Pegawai */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50">
              <h3 className="font-bold text-slate-800">Buat Akun Login Pegawai</h3>
              <button onClick={() => setIsAddModalOpen(false)} className="text-slate-400 hover:text-slate-700 transition-colors cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddSubmit} className="p-4 space-y-3.5">
              {modalError && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                  <span>{modalError}</span>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Pilih Pegawai</label>
                <select
                  required
                  value={newAkun.pegawaiId}
                  onChange={(e) => handleSelectPegawai(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white"
                >
                  <option value="">-- Pilih nama dari Data Pegawai --</option>
                  {pegawaiTanpaAkun.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nama} ({p.nip})
                    </option>
                  ))}
                </select>
                {pegawaiTanpaAkun.length === 0 && (
                  <p className="mt-1.5 text-[11px] text-amber-600">
                    Semua pegawai sudah memiliki akun, atau belum ada data pegawai. Tambahkan pegawai terlebih dahulu di menu Data Pegawai.
                  </p>
                )}
              </div>

              {selectedPegawaiForAkun && (
                <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5 text-xs text-slate-600 space-y-1">
                  <div className="font-semibold text-slate-800">{selectedPegawaiForAkun.nama}</div>
                  <div>NIP: <span className="font-mono">{selectedPegawaiForAkun.nip}</span></div>
                  <div>Jabatan: {selectedPegawaiForAkun.jabatan}</div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Username</label>
                  <input required type="text" placeholder="contoh: budi.santoso" value={newAkun.username} onChange={e => setNewAkun({ ...newAkun, username: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Role Akun</label>
                  <select value={newAkun.role} onChange={e => setNewAkun({ ...newAkun, role: e.target.value as 'ADMIN' | 'SUPER_ADMIN' })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white">
                    <option value="ADMIN">ADMIN</option>
                    <option value="SUPER_ADMIN">SUPER ADMIN</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Password Awal</label>
                <input required minLength={8} type="password" placeholder="Min. 8 karakter (huruf & angka)" value={newAkun.password} onChange={e => setNewAkun({ ...newAkun, password: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none" />
              </div>
              <div className="pt-2">
                <button type="submit" disabled={isSubmitting || pegawaiTanpaAkun.length === 0} className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer">
                  {isSubmitting ? 'Menyimpan...' : 'Aktifkan Akun'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Reset Password */}
      {isResetModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50">
              <h3 className="font-bold text-slate-800">Reset Password</h3>
              <button onClick={() => setIsResetModalOpen(false)} className="text-slate-400 hover:text-slate-700 transition-colors cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleResetSubmit} className="p-4 space-y-4">
              {modalError && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                  <span>{modalError}</span>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Password Baru (min. 8 karakter, huruf &amp; angka)</label>
                <input required minLength={8} type="text" value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="Masukkan password baru" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 focus:outline-none" />
              </div>
              <div className="pt-2">
                <button type="submit" disabled={isSubmitting} className="w-full bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-white py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer">
                  {isSubmitting ? 'Memperbarui...' : 'Perbarui Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Ubah Role */}
      {isRoleModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50">
              <h3 className="font-bold text-slate-800">Ubah Role Akun</h3>
              <button onClick={() => setIsRoleModalOpen(false)} className="text-slate-400 hover:text-slate-700 transition-colors cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleRoleSubmit} className="p-4 space-y-4">
              {modalError && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                  <span>{modalError}</span>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Pilih Level Akses</label>
                <select value={newRole} onChange={e => setNewRole(e.target.value as PegawaiRole)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white">
                  <option value="ADMIN">ADMIN (Administrator Unit)</option>
                  <option value="SUPER_ADMIN">SUPER ADMIN</option>
                </select>
              </div>
              <div className="pt-2">
                <button type="submit" disabled={isSubmitting} className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer">
                  {isSubmitting ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Hapus Akses Akun */}
      {revokeTarget && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50">
              <h3 className="font-bold text-slate-800">Hapus Akses Akun</h3>
              <button onClick={() => setRevokeTarget(null)} className="text-slate-400 hover:text-slate-700 transition-colors cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 space-y-4">
              {modalError && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                  <span>{modalError}</span>
                </div>
              )}
              <p className="text-sm text-slate-600 leading-relaxed">
                Cabut akses login untuk <span className="font-bold text-slate-900">{revokeTarget.nama}</span>? Akun ini tidak akan lagi bisa masuk ke web, namun data pegawainya tetap tersimpan untuk pengisian penugasan.
              </p>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRevokeTarget(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleRevokeAccess}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-xs font-semibold text-white transition-colors cursor-pointer"
                >
                  {isSubmitting ? 'Memproses...' : 'Hapus Akses'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
