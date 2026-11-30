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
    <div className="p-2 sm:p-4 max-w-7xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-1 pt-1">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-[#ECF2FF] text-[#5D87FF] flex items-center justify-center shrink-0">
            <Users className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900 tracking-tight">Data Pegawai</h1>
            <p className="text-xs text-slate-500">
              Kelola dan lihat daftar seluruh pegawai yang terdaftar di sistem.
            </p>
          </div>
        </div>
        {isSuperAdmin && (
          <button
            type="button"
            onClick={() => navigate('/super-admin/anggota/tambah')}
            className="inline-flex items-center gap-2 rounded-xl bg-[#5D87FF] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#4A75F2] transition cursor-pointer shrink-0"
          >
            <UserPlus className="h-4 w-4" /> Tambah Pegawai Baru
          </button>
        )}
      </div>

      {/* Main Card */}
      <div className="bg-white border border-slate-100 rounded-2xl shadow-[0_6px_24px_-6px_rgba(30,64,175,0.08)] overflow-hidden">
        {/* Toolbar */}
        <div className="p-4 border-b border-slate-100 flex flex-col md:flex-row gap-3 items-center bg-white">
          <div className="relative flex-1 w-full">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Cari berdasarkan nama atau NIP..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-[#F8FAFD] border border-slate-200 rounded-xl text-sm text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white transition-all"
            />
          </div>

          <div className="flex flex-wrap gap-2.5 w-full md:w-auto">
            <div className="relative min-w-[160px] flex-1 md:flex-none">
              <select
                value={unitFilter}
                onChange={(e) => setUnitFilter(e.target.value)}
                className="w-full appearance-none px-3.5 py-2 pr-8 bg-[#F8FAFD] border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all cursor-pointer"
              >
                <option value="Semua Unit Kerja">Semua Unit Kerja</option>
                {unitOptions.map((unit) => (
                  <option key={unit.kode} value={unit.kode}>
                    {unit.kode}
                  </option>
                ))}
              </select>
              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
            </div>

            <div className="relative min-w-[140px] flex-1 md:flex-none">
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="w-full appearance-none px-3.5 py-2 pr-8 bg-[#F8FAFD] border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all cursor-pointer"
              >
                <option value="Semua Role">Semua Role</option>
                <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                <option value="ADMIN">ADMIN</option>
                <option value="APPROVAL">APPROVAL</option>
                <option value="USER">PEGAWAI</option>
              </select>
              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
            </div>

            <div className="relative min-w-[170px] flex-1 md:flex-none">
              <select
                value={jabatanFilter}
                onChange={(e) => setJabatanFilter(e.target.value)}
                className="w-full appearance-none px-3.5 py-2 pr-8 bg-[#F8FAFD] border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all cursor-pointer"
              >
                <option>Semua Jabatan</option>
                {Array.from(new Set(pegawaiList.map((p) => p.jabatan).filter(Boolean))).map((j) => (
                  <option key={j}>{j}</option>
                ))}
              </select>
              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
            </div>
          </div>
        </div>

        {/* Table Data */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-[#F8FAFD] border-b border-slate-100 text-[11px] uppercase tracking-wider font-bold text-slate-500">
              <tr>
                <th className="px-6 py-3.5">Pegawai</th>
                <th className="px-6 py-3.5">Jabatan</th>
                <th className="px-6 py-3.5">Unit Kerja</th>
                <th className="px-6 py-3.5">Role</th>
                {isSuperAdmin && <th className="px-6 py-3.5 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredPegawai.length > 0 ? (
                filteredPegawai.map((pegawai) => {
                  const colorCode = UNIT_COLORS[pegawai.unitKerja];
                  const finalUnitClasses = colorCode
                    ? `${colorCode.bg} ${colorCode.text}`
                    : 'bg-blue-50 text-blue-600';
                  const roleBg = getRoleBadgeClass(pegawai.role);
                  const roleLabel =
                    !pegawai.role || pegawai.role === 'USER' ? 'PEGAWAI' : pegawai.role;

                  return (
                    <tr
                      key={pegawai.id}
                      className="hover:bg-slate-50/50 transition-colors group bg-white"
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-4">
                          <PegawaiAvatar
                            nama={pegawai.nama}
                            src={pegawai.fotoAvatar}
                            className="w-10 h-10 border border-slate-200 shadow-xs"
                            textClassName="text-xs"
                          />
                          <div>
                            <div className="font-bold text-slate-800 text-sm">{pegawai.nama}</div>
                            <div className="text-xs text-slate-400 font-medium mt-0.5">
                              NIP. {pegawai.nip}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div>
                          <div className="font-medium text-slate-600 text-sm">
                            {pegawai.jabatan}
                          </div>
                          <div className="text-xs text-slate-400 mt-0.5">
                            {pegawai.email || '-'}
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-bold tracking-wide ${finalUnitClasses}`}
                        >
                          {pegawai.unitKerja}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-bold uppercase tracking-wider ${roleBg}`}
                        >
                          {roleLabel}
                        </span>
                      </td>
                      {isSuperAdmin && (
                        <td className="px-6 py-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => navigate(`/super-admin/anggota/edit?id=${pegawai.id}`)}
                              className="p-1.5 text-slate-400 hover:text-purple-600 hover:bg-purple-50 rounded-lg transition-colors cursor-pointer"
                              title="Edit Data Pegawai"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                navigate(`/super-admin/anggota/hapus?id=${pegawai.id}`)
                              }
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                              title="Hapus / Nonaktifkan"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={isSuperAdmin ? 5 : 4} className="px-6 py-12 text-center text-slate-500">
                    Tidak ada data pegawai yang ditemukan.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

