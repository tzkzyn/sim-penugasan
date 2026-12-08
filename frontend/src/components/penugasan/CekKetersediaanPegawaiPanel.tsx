import { useMemo, useState } from 'react';
import type { AjuanSuratTugas, Pegawai } from '@/types';
import {
  DEFAULT_JAM_MULAI,
  DEFAULT_JAM_SELESAI,
  detectScheduleConflicts,
  formatJamRange,
  getAssignablePegawaiList,
  getPegawaiDinasStats,
  isSamePegawai,
} from '@/utils/penugasanHelpers';
import {
  AlertTriangle,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  MapPin,
  Plus,
  Search,
  UserSearch,
  X,
} from 'lucide-react';

interface CekKetersediaanPegawaiPanelProps {
  tasks: AjuanSuratTugas[];
  pegawaiList: Pegawai[];
  onAssignPegawai: (params: {
    pegawaiId: string;
    tanggalMulai: string;
    tanggalSelesai: string;
    jamMulai: string;
    jamSelesai: string;
  }) => void;
}

const toLocalIsoToday = (): string => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const CekKetersediaanPegawaiPanel = ({
  tasks,
  pegawaiList,
  onAssignPegawai,
}: CekKetersediaanPegawaiPanelProps) => {
  const todayIso = useMemo(() => toLocalIsoToday(), []);
  const [query, setQuery] = useState('');
  const [selectedPegawaiId, setSelectedPegawaiId] = useState<string | null>(null);
  const [tanggalMulai, setTanggalMulai] = useState(todayIso);
  const [tanggalSelesai, setTanggalSelesai] = useState(todayIso);

  const assignablePegawai = useMemo(
    () =>
      getAssignablePegawaiList(pegawaiList).sort((a, b) =>
        a.nama.localeCompare(b.nama, 'id'),
      ),
    [pegawaiList],
  );

  const matchedPegawai = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return assignablePegawai
      .filter(
        (p) =>
          p.nama.toLowerCase().includes(q) ||
          (p.nip || '').toLowerCase().includes(q) ||
          (p.unitKerja || '').toLowerCase().includes(q),
      )
      .slice(0, 5);
  }, [assignablePegawai, query]);

  const selectedPegawai = useMemo(
    () => assignablePegawai.find((p) => p.id === selectedPegawaiId) || null,
    [assignablePegawai, selectedPegawaiId],
  );

  const selectedStats = useMemo(
    () => (selectedPegawai ? getPegawaiDinasStats(selectedPegawai, tasks, tanggalMulai) : null),
    [selectedPegawai, tasks, tanggalMulai],
  );

  const selectedConflicts = useMemo(() => {
    if (!selectedPegawai) return [];
    return detectScheduleConflicts(
      {
        tanggalMulai,
        tanggalSelesai: tanggalSelesai || tanggalMulai,
        jamMulai: DEFAULT_JAM_MULAI,
        jamSelesai: DEFAULT_JAM_SELESAI,
        pegawaiDitugaskan: [selectedPegawai],
      },
      tasks,
    );
  }, [selectedPegawai, tanggalMulai, tanggalSelesai, tasks]);

  const activePegawaiSchedules = useMemo(() => {
    if (!selectedPegawai) return [];
    return tasks
      .filter(
        (t) =>
          t.status !== 'DITOLAK' &&
          t.status !== 'DRAFT' &&
          (t.pegawaiDitugaskan || []).some((p) => isSamePegawai(p, selectedPegawai)),
      )
      .sort((a, b) => b.tanggalMulai.localeCompare(a.tanggalMulai, 'id'));
  }, [selectedPegawai, tasks]);

  return (
    <div className="bg-white rounded-3xl shadow-[0_6px_24px_-8px_rgba(90,129,250,0.08)] p-4 sm:p-5 space-y-3">
      {/* Bar Cek Cepat Satu Baris */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="w-8 h-8 rounded-xl bg-blue-50 text-[#5A81FA] flex items-center justify-center">
            <UserSearch className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-xs sm:text-sm font-bold text-slate-900 leading-tight">
              Cek Jadwal Pegawai
            </h2>
            <p className="text-[11px] text-slate-400">
              Cek bentrokan &amp; beban sebelum input
            </p>
          </div>
        </div>

        <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-6 relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (!e.target.value.trim()) setSelectedPegawaiId(null);
              }}
              placeholder="Cari Nama atau NIP pegawai..."
              className="w-full rounded-2xl bg-[#F5F7FB] pl-9 pr-8 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/25"
            />
            {(query || selectedPegawaiId) && (
              <button
                type="button"
                aria-label="Hapus pencarian"
                onClick={() => {
                  setQuery('');
                  setSelectedPegawaiId(null);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="sm:col-span-3">
            <input
              type="date"
              aria-label="Tanggal mulai cek jadwal"
              value={tanggalMulai}
              onChange={(e) => {
                setTanggalMulai(e.target.value);
                if (!tanggalSelesai || tanggalSelesai < e.target.value) {
                  setTanggalSelesai(e.target.value);
                }
              }}
              className="w-full rounded-2xl bg-[#F5F7FB] px-3 py-2 text-xs text-slate-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/25"
            />
          </div>

          <div className="sm:col-span-3">
            <input
              type="date"
              aria-label="Tanggal selesai cek jadwal"
              min={tanggalMulai}
              value={tanggalSelesai}
              onChange={(e) => setTanggalSelesai(e.target.value)}
              className="w-full rounded-2xl bg-[#F5F7FB] px-3 py-2 text-xs text-slate-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/25"
            />
          </div>
        </div>
      </div>

      {/* Dropdown Hasil Pencarian Cepat */}
      {query.trim().length > 0 && !selectedPegawai && (
        <div className="rounded-2xl border border-slate-100 bg-[#F8FAFD] p-2.5 space-y-1.5">
          {matchedPegawai.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-2">
              Pegawai tidak ditemukan.
            </p>
          ) : (
            matchedPegawai.map((p) => {
              const pStats = getPegawaiDinasStats(p, tasks, tanggalMulai);
              const pConflicts = detectScheduleConflicts(
                {
                  tanggalMulai,
                  tanggalSelesai: tanggalSelesai || tanggalMulai,
                  jamMulai: DEFAULT_JAM_MULAI,
                  jamSelesai: DEFAULT_JAM_SELESAI,
                  pegawaiDitugaskan: [p],
                },
                tasks,
              );
              const isConflict = pConflicts.length > 0;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setSelectedPegawaiId(p.id);
                    setQuery(p.nama);
                  }}
                  className={`w-full flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl px-3.5 py-2 text-left transition border cursor-pointer ${
                    isConflict
                      ? 'bg-rose-50/70 border-rose-200 hover:border-rose-300'
                      : 'bg-white border-slate-200/70 hover:border-[#5A81FA]'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">{p.nama}</p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {p.nip || '-'} · {p.unitKerja || '-'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] font-semibold text-slate-500">
                      Mg {pStats.dinasMingguIni} · Bln {pStats.dinasBulanIni}
                    </span>
                    {isConflict ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[10px] font-bold text-rose-700">
                        <AlertTriangle className="h-3 w-3" />
                        Bentrok
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                        <CheckCircle2 className="h-3 w-3" />
                        Kosong
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      )}

      {/* Detail Hasil Cek Pegawai */}
      {selectedPegawai && selectedStats && (
        <div
          className={`rounded-2xl border p-4 space-y-3 ${
            selectedConflicts.length > 0
              ? 'bg-rose-50/50 border-rose-200'
              : 'bg-emerald-50/40 border-emerald-200'
          }`}
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-extrabold text-slate-900">{selectedPegawai.nama}</h3>
                <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold text-[#5A81FA] border border-slate-200">
                  {selectedPegawai.unitKerja || '-'}
                </span>
                {selectedConflicts.length > 0 ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Bentrok Jadwal
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Tersedia
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {selectedPegawai.nip || '-'} · {selectedPegawai.jabatan || '-'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-xl bg-white border border-slate-200 px-3 py-1.5 text-[11px] font-semibold text-slate-700">
                Minggu Ini: <strong>{selectedStats.dinasMingguIni}</strong> · Bulan Ini:{' '}
                <strong>{selectedStats.dinasBulanIni}</strong> · Total:{' '}
                <strong>{selectedStats.totalDinas}</strong>
              </span>

              <button
                type="button"
                disabled={selectedConflicts.length > 0}
                onClick={() =>
                  onAssignPegawai({
                    pegawaiId: selectedPegawai.id,
                    tanggalMulai,
                    tanggalSelesai: tanggalSelesai || tanggalMulai,
                    jamMulai: DEFAULT_JAM_MULAI,
                    jamSelesai: DEFAULT_JAM_SELESAI,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#5A81FA] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#466BE0] disabled:opacity-45 disabled:cursor-not-allowed transition cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tugaskan</span>
              </button>
            </div>
          </div>

          {selectedConflicts.length > 0 && (
            <div className="rounded-xl bg-white/90 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700 space-y-1">
              {selectedConflicts.map((c, idx) => (
                <p key={`${c.conflictingTask.id}-${idx}`} className="text-[11px]">
                  • Bentrok dengan <span className="font-mono font-bold">{c.conflictingTask.nomorSurat}</span>{' '}
                  — <strong>{c.conflictingTask.perihal}</strong> ({c.overlapStartDate}
                  {c.overlapEndDate !== c.overlapStartDate ? ` s/d ${c.overlapEndDate}` : ''})
                </p>
              ))}
            </div>
          )}

          {activePegawaiSchedules.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold text-slate-600 flex items-center gap-1.5">
                <CalendarCheck2 className="h-3.5 w-3.5 text-[#5A81FA]" />
                Jadwal Terdaftar ({activePegawaiSchedules.length})
              </p>
              <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                {activePegawaiSchedules.map((t) => (
                  <div
                    key={t.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 rounded-xl bg-white/90 px-3 py-2 text-xs border border-slate-100"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-800 truncate">{t.perihal}</p>
                      <p className="text-[11px] text-slate-500 flex items-center gap-1.5 truncate">
                        <MapPin className="h-3 w-3 text-slate-400 shrink-0" />
                        <span className="truncate">{t.lokasiPenugasan}</span>
                      </p>
                    </div>
                    <div className="text-left sm:text-right shrink-0 text-[11px] text-slate-600">
                      <span className="font-semibold">
                        {t.tanggalMulai}
                        {t.tanggalSelesai && t.tanggalSelesai !== t.tanggalMulai
                          ? ` s/d ${t.tanggalSelesai}`
                          : ''}
                      </span>
                      <span className="ml-2 text-slate-400 inline-flex items-center gap-0.5">
                        <Clock className="h-2.5 w-2.5" />
                        {formatJamRange(t.jamMulai, t.jamSelesai)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
