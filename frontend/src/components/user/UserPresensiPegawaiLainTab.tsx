import { useMemo, useState } from 'react';
import { UNIT_COLORS } from '@/data/dummyData';
import { usePokja } from '@/hooks/usePokja';
import type { PresensiItem } from '@/types';
import { formatDate, toIsoDateString } from '@/utils/formatter';
import { buildUnitKerjaOptions } from '@/utils/penugasanHelpers';
import { Filter, Search } from 'lucide-react';
import { PegawaiAvatar } from '@/components/ui/PegawaiAvatar';

interface UserPresensiPegawaiLainTabProps {
  riwayatPresensi: PresensiItem[];
}

export function UserPresensiPegawaiLainTab({
  riwayatPresensi,
}: UserPresensiPegawaiLainTabProps) {
  const { pokjas } = usePokja();
  const unitOptions = useMemo(() => buildUnitKerjaOptions(pokjas), [pokjas]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUnits, setSelectedUnits] = useState<string[]>([]);
  const [isUnitFilterOpen, setIsUnitFilterOpen] = useState(false);
  const [filterStatus, setFilterStatus] = useState('ALL');

  const filteredPresensiLain = useMemo(() => {
    return riwayatPresensi.filter((item) => {
      const matchesSearch =
        item.nama.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.nip.includes(searchQuery) ||
        (item.lokasiPresensiMasuk &&
          item.lokasiPresensiMasuk.toLowerCase().includes(searchQuery.toLowerCase()));
      const matchesUnit = selectedUnits.length === 0 || selectedUnits.includes(item.unitKerja);
      const matchesStatus =
        filterStatus === 'ALL' ||
        (filterStatus === 'IZIN'
          ? item.status === 'IZIN' || item.status === 'SAKIT'
          : item.status === filterStatus);
      return matchesSearch && matchesUnit && matchesStatus;
    });
  }, [riwayatPresensi, searchQuery, selectedUnits, filterStatus]);

  return (
    <div className="space-y-5">
      {/* Bar Pencarian & Filter Mengambang */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Cari Pegawai, NIP, atau Lokasi..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-2xl bg-white pl-11 pr-4 py-2.5 text-xs sm:text-sm text-slate-700 placeholder:text-slate-400 shadow-[0_4px_16px_-6px_rgba(90,129,250,0.1)] focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/25"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsUnitFilterOpen((open) => !open)}
              className="flex items-center gap-2 rounded-2xl bg-white px-4 py-2.5 text-xs font-semibold text-slate-600 shadow-[0_4px_16px_-6px_rgba(90,129,250,0.1)] hover:text-[#5A81FA] cursor-pointer"
            >
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <span>{selectedUnits.length === 0 ? 'Semua Unit Kerja' : `${selectedUnits.length} unit dipilih`}</span>
            </button>
            {isUnitFilterOpen && (
              <div
                className="absolute right-0 top-full z-30 mt-2 w-56 rounded-2xl border border-slate-100 bg-white p-2.5 shadow-xl"
                onMouseLeave={() => setIsUnitFilterOpen(false)}
              >
                <div className="flex items-center justify-between border-b border-slate-100 px-2 pb-2">
                  <span className="text-xs font-bold text-slate-700">Filter Unit Kerja</span>
                  {selectedUnits.length > 0 && (
                    <button type="button" onClick={() => setSelectedUnits([])} className="text-[11px] font-semibold text-[#5A81FA] hover:underline">
                      Reset
                    </button>
                  )}
                </div>
                <div className="space-y-1 pt-2">
                  {unitOptions.map(({ kode: unit }) => (
                    <label key={unit} className="flex cursor-pointer items-center gap-2 rounded-xl px-2 py-1.5 text-xs text-slate-700 hover:bg-[#F5F7FB]">
                      <input
                        type="checkbox"
                        checked={selectedUnits.includes(unit)}
                        onChange={() =>
                          setSelectedUnits((current) =>
                            current.includes(unit) ? current.filter((selected) => selected !== unit) : [...current, unit]
                          )
                        }
                        className="h-4 w-4 rounded border-slate-300 accent-[#5A81FA]"
                      />
                      <span>{unit}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="rounded-2xl bg-white px-4 py-2.5 text-xs font-semibold text-slate-600 shadow-[0_4px_16px_-6px_rgba(90,129,250,0.1)] focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/25 cursor-pointer"
          >
            <option value="ALL">Semua Status</option>
            <option value="HADIR">Hadir</option>
            <option value="TERLAMBAT">Terlambat</option>
            <option value="IZIN">Izin / Sakit</option>
            <option value="ALFA">Alfa</option>
          </select>
        </div>
      </div>

      {/* Daftar Log Mengambang */}
      <div className="bg-white rounded-3xl p-6 shadow-[0_6px_24px_-8px_rgba(90,129,250,0.08)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-slate-900 text-base">Log Presensi Pegawai Lintas Unit</h3>
            <p className="text-xs text-slate-400">Update Realtime • {formatDate(toIsoDateString())}</p>
          </div>
          <span className="rounded-full bg-[#F5F7FB] px-3 py-1 text-xs font-semibold text-[#5A81FA]">
            {filteredPresensiLain.length} Data
          </span>
        </div>

        {filteredPresensiLain.length > 0 ? (
          <div className="space-y-2.5">
            <div className="hidden lg:grid grid-cols-12 gap-4 px-4 text-[11px] font-semibold text-slate-400">
              <span className="col-span-5">Pegawai</span>
              <span className="col-span-2">Unit Kerja</span>
              <span className="col-span-2">Jam Masuk</span>
              <span className="col-span-2">Jam Keluar</span>
              <span className="col-span-1 text-right">Status</span>
            </div>

            {filteredPresensiLain.map((item) => {
              const unitColor = UNIT_COLORS[item.unitKerja] || { bg: 'bg-slate-100', text: 'text-slate-800' };

              return (
                <div
                  key={item.id}
                  className="grid grid-cols-1 lg:grid-cols-12 items-start lg:items-center gap-3 rounded-2xl bg-[#F8FAFD] px-4 py-3.5 text-xs sm:text-sm hover:bg-slate-100/80 transition-colors"
                >
                  <div className="lg:col-span-5 flex items-center gap-3 min-w-0">
                    <PegawaiAvatar nama={item.nama} className="w-9 h-9 shrink-0" textClassName="text-xs" />
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 truncate">{item.nama}</p>
                      <p className="text-[11px] text-slate-400 font-mono">NIP: {item.nip}</p>
                    </div>
                  </div>
                  <div className="lg:col-span-2">
                    <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${unitColor.bg} ${unitColor.text}`}>
                      {item.unitKerja}
                    </span>
                  </div>
                  <div className="lg:col-span-2 font-mono font-semibold text-emerald-700">{item.jamMasuk}</div>
                  <div className="lg:col-span-2 font-mono font-semibold text-amber-700">{item.jamKeluar || '-'}</div>
                  <div className="lg:col-span-1 lg:text-right">
                    <span
                      className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                        item.status === 'HADIR'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : item.status === 'TERLAMBAT'
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : item.status === 'ALFA'
                          ? 'bg-red-100 text-red-800 border-red-300'
                          : 'bg-sky-50 text-sky-700 border-sky-200'
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl bg-[#F8FAFD] px-6 py-10 text-center text-xs text-slate-400">
            Belum ada log presensi pegawai untuk filter yang dipilih.
          </div>
        )}
      </div>
    </div>
  );
}

