import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, Edit2, Search, Trash2, UserPlus, Users } from 'lucide-react';
import { usePenugasan } from '@/context/PenugasanContext';
import { usePokja } from '@/hooks/usePokja';
import { UNIT_COLORS } from '@/data/dummyData';
import { useAuth } from '@/hooks/useAuth';
import { PegawaiAvatar } from '@/components/ui/PegawaiAvatar';
import { getRoleBadgeClass } from '@/utils/formatter';
import { buildUnitKerjaOptions } from '@/utils/penugasanHelpers';

export const AnggotaPage = () => {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const { pegawaiList } = usePenugasan();
  const { pokjas } = usePokja();
  const unitOptions = useMemo(
    () => buildUnitKerjaOptions(pokjas, pegawaiList.map((p) => p.unitKerja)),
    [pokjas, pegawaiList],
  );
  const navigate = useNavigate();

  const [searchTerm, setSearchTerm] = useState('');
  const [unitFilter, setUnitFilter] = useState('Semua Unit Kerja');
  const [roleFilter, setRoleFilter] = useState('Semua Role');
  const [jabatanFilter, setJabatanFilter] = useState('Semua Jabatan');

  const filteredPegawai = pegawaiList.filter((pegawai) => {
    const matchesSearch =
      pegawai.nama.toLowerCase().includes(searchTerm.toLowerCase()) ||
      pegawai.nip.includes(searchTerm);
    const matchesUnit = unitFilter === 'Semua Unit Kerja' || pegawai.unitKerja === unitFilter;
    const matchesRole =
      roleFilter === 'Semua Role' ||
      (roleFilter === 'USER'
        ? pegawai.role === 'USER' || pegawai.role === 'PEGAWAI'
        : pegawai.role === roleFilter);
    const matchesJabatan = jabatanFilter === 'Semua Jabatan' || pegawai.jabatan === jabatanFilter;

    return matchesSearch && matchesUnit && matchesRole && matchesJabatan;
  });

  return (
    <div className="max-w-[1400px] mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#5A81FA] text-white flex items-center justify-center shadow-sm shadow-[#5A81FA]/25 shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900 tracking-tight">Data Pegawai</h1>
            <p className="text-xs text-slate-400">
              Kelola dan lihat daftar seluruh pegawai yang terdaftar di sistem.
            </p>
          </div>
        </div>
        {isSuperAdmin && (
          <button
            type="button"
            onClick={() => navigate('/super-admin/anggota/tambah')}
            className="inline-flex items-center gap-2 rounded-2xl bg-[#5A81FA] px-5 py-2.5 text-xs font-bold text-white shadow-[0_8px_20px_-6px_rgba(90,129,250,0.45)] hover:bg-[#466BE0] transition cursor-pointer shrink-0"
          >
            <UserPlus className="h-4 w-4" /> Tambah Pegawai Baru
          </button>
        )}
      </div>

      {/* Bar Pencarian & Filter Mengambang */}
      <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Cari berdasarkan nama atau NIP..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full rounded-2xl bg-white pl-11 pr-4 py-2.5 text-xs sm:text-sm text-slate-700 placeholder:text-slate-400 shadow-[0_4px_16px_-6px_rgba(90,129,250,0.1)] focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/25"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <div className="relative">
            <select
              value={unitFilter}
              onChange={(e) => setUnitFilter(e.target.value)}
              className="appearance-none rounded-2xl bg-white pl-4 pr-9 py-2.5 text-xs font-semibold text-slate-600 shadow-[0_4px_16px_-6px_rgba(90,129,250,0.1)] focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/25 cursor-pointer"
            >
              <option value="Semua Unit Kerja">Semua Unit Kerja</option>
              {unitOptions.map((unit) => (
                <option key={unit.kode} value={unit.kode}>
                  {unit.kode}
                </option>
              ))}
            </select>
            <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
          </div>

          <div className="relative">
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="appearance-none rounded-2xl bg-white pl-4 pr-9 py-2.5 text-xs font-semibold text-slate-600 shadow-[0_4px_16px_-6px_rgba(90,129,250,0.1)] focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/25 cursor-pointer"
            >
              <option value="Semua Role">Semua Role</option>
              <option value="SUPER_ADMIN">SUPER_ADMIN</option>
              <option value="ADMIN">ADMIN</option>
              <option value="APPROVAL">APPROVAL</option>
              <option value="USER">PEGAWAI</option>
            </select>
            <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
          </div>

          <div className="relative">
            <select
              value={jabatanFilter}
              onChange={(e) => setJabatanFilter(e.target.value)}
              className="appearance-none rounded-2xl bg-white pl-4 pr-9 py-2.5 text-xs font-semibold text-slate-600 shadow-[0_4px_16px_-6px_rgba(90,129,250,0.1)] focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/25 cursor-pointer max-w-[200px]"
            >
              <option>Semua Jabatan</option>
              {Array.from(new Set(pegawaiList.map((p) => p.jabatan).filter(Boolean))).map((j) => (
                <option key={j}>{j}</option>
              ))}
            </select>
            <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
          </div>
        </div>
      </div>

      {/* Main Card (Floating Rows) */}
      <div className="bg-white rounded-3xl p-6 shadow-[0_6px_24px_-8px_rgba(90,129,250,0.08)] space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900">Daftar Pegawai</h2>
          <span className="rounded-full bg-[#F5F7FB] px-3 py-1 text-xs font-semibold text-[#5A81FA]">
            {filteredPegawai.length} Pegawai
          </span>
        </div>

        {filteredPegawai.length > 0 ? (
          <div className="space-y-2.5">
            <div className="hidden lg:grid grid-cols-12 gap-4 px-4 text-[11px] font-semibold text-slate-400">
              <span className="col-span-4">Pegawai</span>
              <span className="col-span-4">Jabatan &amp; Email</span>
              <span className="col-span-2">Unit Kerja</span>
              <span className={isSuperAdmin ? 'col-span-1' : 'col-span-2 text-right'}>Role</span>
              {isSuperAdmin && <span className="col-span-1 text-right">Aksi</span>}
            </div>

            {filteredPegawai.map((pegawai) => {
              const colorCode = UNIT_COLORS[pegawai.unitKerja];
              const finalUnitClasses = colorCode
                ? `${colorCode.bg} ${colorCode.text}`
                : 'bg-[#5A81FA]/10 text-[#5A81FA]';
              const roleBg = getRoleBadgeClass(pegawai.role);
              const roleLabel =
                !pegawai.role || pegawai.role === 'USER' ? 'PEGAWAI' : pegawai.role;

              return (
                <div
                  key={pegawai.id}
                  className="grid grid-cols-1 lg:grid-cols-12 items-start lg:items-center gap-3 rounded-2xl bg-[#F8FAFD] px-4 py-3.5 hover:bg-slate-100/80 transition-colors"
                >
                  <div className="lg:col-span-4 flex items-center gap-3 min-w-0">
                    <PegawaiAvatar
                      nama={pegawai.nama}
                      src={pegawai.fotoAvatar}
                      className="w-10 h-10 shrink-0"
                      textClassName="text-xs"
                    />
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 text-sm truncate">{pegawai.nama}</div>
                      <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                        NIP. {pegawai.nip}
                      </div>
                    </div>
                  </div>

                  <div className="lg:col-span-4 min-w-0">
                    <div className="font-medium text-slate-700 text-xs sm:text-sm truncate">
                      {pegawai.jabatan}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      {pegawai.email || '-'}
                    </div>
                  </div>

                  <div className="lg:col-span-2">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${finalUnitClasses}`}
                    >
                      {pegawai.unitKerja}
                    </span>
                  </div>

                  <div className={isSuperAdmin ? 'lg:col-span-1' : 'lg:col-span-2 lg:text-right'}>
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${roleBg}`}
                    >
                      {roleLabel}
                    </span>
                  </div>

                  {isSuperAdmin && (
                    <div className="lg:col-span-1 flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => navigate(`/super-admin/anggota/edit?id=${pegawai.id}`)}
                        className="p-2 text-slate-400 hover:text-[#5A81FA] hover:bg-white rounded-xl transition-colors cursor-pointer"
                        title="Edit Data Pegawai"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          navigate(`/super-admin/anggota/hapus?id=${pegawai.id}`)
                        }
                        className="p-2 text-slate-400 hover:text-rose-600 hover:bg-white rounded-xl transition-colors cursor-pointer"
                        title="Hapus / Nonaktifkan"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl bg-[#F8FAFD] px-6 py-12 text-center text-xs text-slate-400">
            Tidak ada data pegawai yang ditemukan.
          </div>
        )}
      </div>
    </div>
  );
};

