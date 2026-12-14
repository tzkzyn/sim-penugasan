import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { UNIT_COLORS } from '@/data/dummyData';
import { useAuth } from '@/hooks/useAuth';
import { usePenugasan } from '@/context/PenugasanContext';
import { usePokja } from '@/hooks/usePokja';
import type { AjuanSuratTugas } from '@/types';
import { getAdminBasePath } from '@/utils/formatter';
import {
  buildUnitKerjaOptions,
  downloadFileUrl,
  formatJamRange,
  getPegawaiDinasStats,
  hasLaporan,
  isSafeFileUrl,
  resolveLivePegawai,
} from '@/utils/penugasanHelpers';
import { UnduhRekapJpModal } from '@/components/penugasan/UnduhRekapJpModal';
import { InputPenugasanManualModal } from '@/components/penugasan/InputPenugasanManualModal';
import { CekKetersediaanPegawaiPanel } from '@/components/penugasan/CekKetersediaanPegawaiPanel';
import { TopPegawaiChart } from '@/components/penugasan/TopPegawaiChart';
import {
  ArrowLeft,
  BarChart3,
  Briefcase,
  Building2,
  ChevronDown,
  Download,
  FileDown,
  Plus,
  Search,
  Table2,
} from 'lucide-react';

type SubTab = 'tabelrekap' | 'unitkerja' | 'jabatan';
type SortKey =
  | 'no'
  | 'nama'
  | 'nip'
  | 'jabatan'
  | 'tanggal'
  | 'kegiatan'
  | 'tempat'
  | 'pembiayaan';
type SortDir = 'asc' | 'desc';

const SUB_TABS: { key: SubTab; label: string; icon: ReactNode }[] = [
  { key: 'tabelrekap', label: 'Ringkasan Pegawai', icon: <Table2 className="w-3.5 h-3.5" /> },
  { key: 'unitkerja', label: 'Per Unit Kerja', icon: <Building2 className="w-3.5 h-3.5" /> },
  { key: 'jabatan', label: 'Per Jabatan', icon: <Briefcase className="w-3.5 h-3.5" /> },
];

const formatSumberBiayaLabel = (biaya?: AjuanSuratTugas['sumberBiaya']): string => {
  if (!biaya || !biaya.trim()) return '-';
  if (biaya === 'DIPA') return 'DIPA';
  if (biaya === 'PENYELENGGARA') return 'Penyelenggara';
  if (biaya === 'LAINNYA') return 'Lainnya';
  return biaya.trim();
};

const formatStatusBadge = (
  status: AjuanSuratTugas['status'],
): { label: string; className: string } => {
  if (status === 'SURAT_TERBIT') {
    return { label: 'Terbit', className: 'bg-emerald-50 text-emerald-700' };
  }
  if (status === 'PERSETUJUAN_PIMPINAN') {
    return { label: 'Tercatat', className: 'bg-blue-50 text-blue-700' };
  }
  return { label: 'Verifikasi', className: 'bg-amber-50 text-amber-700' };
};

const getRankedBarBackground = (rank: number): string => {
  if (rank === 1) return 'linear-gradient(90deg, #1E3A8A 0%, #3B82F6 100%)';
  if (rank === 2) return '#3B82F6';
  if (rank === 3) return '#60A5FA';
  return '#93C5FD';
};

const RankedBarChart = ({
  data,
  totalValue,
}: {
  data: { label: string; value: number }[];
  totalValue: number;
}) => {
  const [mounted, setMounted] = useState(false);
  const [hoveredLabel, setHoveredLabel] = useState<string | null>(null);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setMounted(true));
    return () => window.cancelAnimationFrame(frame);
  }, [data]);

  const sortedData = useMemo(
    () => [...data].sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, 'id')),
    [data],
  );
  const rawMax = Math.max(...sortedData.map((d) => d.value), 1);
  const scaleMax = Math.max(rawMax, 10);
  const denom = Math.max(totalValue, 1);

  return (
    <div className="rounded-2xl bg-white border border-[#E2E8F0] shadow-[0_2px_10px_-4px_rgba(15,23,42,0.06)] p-4 sm:p-5">
      <div className="space-y-1.5">
        {sortedData.map((item, idx) => {
          const rank = idx + 1;
          const isFirst = rank === 1 && item.value > 0;
          const widthPct = item.value > 0 ? Math.min((item.value / scaleMax) * 100, 100) : 0;
          const pct = Math.round((item.value / denom) * 100);
          const isHovered = hoveredLabel === item.label;

          return (
            <div
              key={item.label}
              onMouseEnter={() => setHoveredLabel(item.label)}
              onMouseLeave={() => setHoveredLabel(null)}
              className="group relative flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3 rounded-xl px-2.5 py-1.5 hover:bg-slate-50/90 transition-colors"
            >
              <div className="sm:w-64 shrink-0 flex items-baseline gap-2 min-w-0">
                <span className="text-[11px] font-medium text-[#64748B] w-7 shrink-0 tabular-nums">
                  #{rank}
                </span>
                <p
                  className={`text-sm truncate leading-snug ${
                    isFirst ? 'font-semibold text-[#0F172A]' : 'font-medium text-[#0F172A]'
                  }`}
                  title={item.label}
                >
                  {item.label}
                </p>
              </div>

              <div className="flex-1 min-w-0 flex items-center gap-3.5">
                <div className="flex-1 h-3 rounded-full bg-[#F1F5F9] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500 ease-out group-hover:brightness-95"
                    style={{
                      width: mounted ? `${item.value > 0 ? Math.max(widthPct, 4) : 0}%` : '0%',
                      background: getRankedBarBackground(rank),
                    }}
                  />
                </div>
                <span
                  className={`text-sm font-bold tabular-nums w-8 text-right shrink-0 ${
                    isFirst ? 'text-[#1E3A8A]' : 'text-[#0F172A]'
                  }`}
                >
                  {item.value}
                </span>
              </div>

              {isHovered && (
                <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 -top-9 z-20 rounded-xl bg-[#0F172A] px-3 py-1.5 text-[11px] text-white shadow-lg whitespace-nowrap">
                  <span className="font-semibold">{item.label}</span>
                  <span className="text-slate-300">
                    {' '}
                    · {item.value} penugasan ({pct}%)
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface SortableHeaderProps {
  label: string;
  sortKey: SortKey;
  activeKey: SortKey;
  direction: SortDir;
  onSort: (key: SortKey) => void;
}

const SortableHeader = ({
  label,
  sortKey,
  activeKey,
  direction: _direction,
  onSort,
}: SortableHeaderProps) => {
  const isActive = activeKey === sortKey;
  return (
    <button
      type="button"
      onClick={() => onSort(sortKey)}
      className={`inline-flex items-center gap-1 text-left font-semibold transition cursor-pointer select-none ${
        isActive ? 'text-[#5A81FA]' : 'text-slate-500 hover:text-slate-800'
      }`}
    >
      <span>{label}</span>
    </button>
  );
};

export const RekapPenugasanPage = ({ embedded = false }: { embedded?: boolean }) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { tasks, pegawaiList } = usePenugasan();
  const { pokjas } = usePokja();

  const canInputManual = !embedded && user?.role === 'ADMIN';

  const [tahun, setTahun] = useState(() => new Date().getFullYear());
  const [bulan, setBulan] = useState<number | 'Semua'>('Semua');
  const [statusScope, setStatusScope] = useState<'AKTIF' | 'SELESAI'>(
    embedded ? 'SELESAI' : 'AKTIF',
  );
  const [subTab, setSubTab] = useState<SubTab>('tabelrekap');
  const [selectedPegawaiNama, setSelectedPegawaiNama] = useState<string | null>(null);
  const [jabatanFilter, setJabatanFilter] = useState<string>('Semua');
  const [unitKerjaFilter, setUnitKerjaFilter] = useState<string>('Semua');
  const [pembiayaanFilter, setPembiayaanFilter] = useState<string>('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('tanggal');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [isRekapModalOpen, setIsRekapModalOpen] = useState(false);
  const rincianCardRef = useRef<HTMLDivElement>(null);
  const [isInputManualOpen, setIsInputManualOpen] = useState(false);
  const [manualPrefill, setManualPrefill] = useState<{
    pegawaiIds?: string[];
    tanggalMulai?: string;
    tanggalSelesai?: string;
    jamMulai?: string;
    jamSelesai?: string;
  }>({});

  const completedTasks = useMemo(
    () => tasks.filter((st) => st.status === 'SURAT_TERBIT' && hasLaporan(st)),
    [tasks],
  );

  const scopedTasks = useMemo(() => {
    if (statusScope === 'SELESAI') {
      return completedTasks;
    }
    return tasks.filter((st) => st.status !== 'DITOLAK' && st.status !== 'DRAFT');
  }, [statusScope, completedTasks, tasks]);

  const penugasanData = useMemo(() => {
    return scopedTasks
      .filter((st) => {
        const matchTahun = st.tanggalMulai.startsWith(String(tahun));
        if (!matchTahun) return false;
        if (bulan === 'Semua') return true;
        const monthStr = st.tanggalMulai.split('-')[1];
        return Number(monthStr) === bulan;
      })
      .flatMap((st) =>
        (st.pegawaiDitugaskan.length > 0 ? st.pegawaiDitugaskan : [st.pengaju]).map((peg) => ({
          pegawai: resolveLivePegawai(peg, pegawaiList),
          suratTugas: st,
        })),
      );
  }, [scopedTasks, pegawaiList, tahun, bulan]);

  const jabatanOptions = useMemo(() => {
    const set = new Set<string>();
    pegawaiList.forEach((p) => {
      if (p.jabatan?.trim()) set.add(p.jabatan.trim());
    });
    penugasanData.forEach((e) => {
      if (e.pegawai.jabatan?.trim()) set.add(e.pegawai.jabatan.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [pegawaiList, penugasanData]);

  const unitOptions = useMemo(
    () =>
      buildUnitKerjaOptions(pokjas, [
        ...pegawaiList.map((p) => p.unitKerja),
        ...penugasanData.map((e) => e.pegawai.unitKerja),
      ]).map((u) => u.kode),
    [pokjas, pegawaiList, penugasanData],
  );

  const rekapTableData = useMemo(() => {
    const countMap = new Map<
      string,
      {
        id: string;
        nip: string;
        nama: string;
        jabatan: string;
        unitKerja: string;
        total: number;
        mingguIni: number;
        bulanIni: number;
      }
    >();
    penugasanData.forEach((e) => {
      const key =
        e.pegawai.nip && e.pegawai.nip !== '-'
          ? `nip:${e.pegawai.nip}`
          : `id:${e.pegawai.id || e.pegawai.nama}`;
      const existing = countMap.get(key);
      if (existing) {
        existing.total += 1;
      } else {
        const beban = getPegawaiDinasStats(e.pegawai, tasks);
        countMap.set(key, {
          id: e.pegawai.id,
          nip: e.pegawai.nip || '-',
          nama: e.pegawai.nama,
          jabatan: e.pegawai.jabatan || '-',
          unitKerja: e.pegawai.unitKerja || 'RBI',
          total: 1,
          mingguIni: beban.dinasMingguIni,
          bulanIni: beban.dinasBulanIni,
        });
      }
    });
    return Array.from(countMap.values()).sort(
      (a, b) => b.total - a.total || a.nama.localeCompare(b.nama, 'id'),
    );
  }, [penugasanData, tasks]);

  const detailedRows = useMemo(() => {
    if (!selectedPegawaiNama) return [];
    const targetName = selectedPegawaiNama.toLowerCase();
    const q = searchQuery.trim().toLowerCase();
    const base = penugasanData
      .map((entry, idx) => ({
        baseIndex: idx + 1,
        pegawai: entry.pegawai,
        suratTugas: entry.suratTugas,
        pembiayaanLabel: formatSumberBiayaLabel(entry.suratTugas.sumberBiaya),
      }))
      .filter((row) => {
        if (row.pegawai.nama.toLowerCase() !== targetName) return false;
        if (pembiayaanFilter !== 'Semua') {
          if (pembiayaanFilter === 'UNSET') {
            if (row.suratTugas.sumberBiaya) return false;
          } else if (row.suratTugas.sumberBiaya !== pembiayaanFilter) {
            return false;
          }
        }
        if (!q) return true;
        return (
          row.suratTugas.perihal.toLowerCase().includes(q) ||
          row.suratTugas.lokasiPenugasan.toLowerCase().includes(q) ||
          (row.suratTugas.lokasiSpesifik || '').toLowerCase().includes(q) ||
          row.pembiayaanLabel.toLowerCase().includes(q)
        );
      });

    const factor = sortDir === 'asc' ? 1 : -1;
    return [...base].sort((a, b) => {
      switch (sortKey) {
        case 'no':
          return (a.baseIndex - b.baseIndex) * factor;
        case 'nama':
          return a.pegawai.nama.localeCompare(b.pegawai.nama, 'id') * factor;
        case 'nip':
          return (a.pegawai.nip || '').localeCompare(b.pegawai.nip || '', 'id') * factor;
        case 'jabatan':
          return (a.pegawai.jabatan || '').localeCompare(b.pegawai.jabatan || '', 'id') * factor;
        case 'tanggal':
          return (
            a.suratTugas.tanggalMulai.localeCompare(b.suratTugas.tanggalMulai, 'id') * factor
          );
        case 'kegiatan':
          return a.suratTugas.perihal.localeCompare(b.suratTugas.perihal, 'id') * factor;
        case 'tempat':
          return (
            a.suratTugas.lokasiPenugasan.localeCompare(b.suratTugas.lokasiPenugasan, 'id') *
            factor
          );
        case 'pembiayaan':
          return a.pembiayaanLabel.localeCompare(b.pembiayaanLabel, 'id') * factor;
        default:
          return 0;
      }
    });
  }, [penugasanData, selectedPegawaiNama, searchQuery, pembiayaanFilter, sortKey, sortDir]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'tanggal' ? 'desc' : 'asc');
    }
  };

  const openPegawaiDetail = (nama: string) => {
    setSelectedPegawaiNama(nama);
    setSearchQuery('');
    setPembiayaanFilter('Semua');
  };

  const jabatanChartData = useMemo(() => {
    const entries =
      jabatanFilter === 'Semua'
        ? penugasanData
        : penugasanData.filter((e) => e.pegawai.jabatan === jabatanFilter);
    const countMap = new Map<string, number>();
    entries.forEach((e) => {
      const jab = e.pegawai.jabatan || 'Lainnya';
      countMap.set(jab, (countMap.get(jab) || 0) + 1);
    });
    const labels = jabatanFilter === 'Semua' ? jabatanOptions : [jabatanFilter];
    return labels.map((j) => ({ label: j, value: countMap.get(j) || 0 }));
  }, [penugasanData, jabatanFilter, jabatanOptions]);

  const unitKerjaChartData = useMemo(() => {
    const entries =
      unitKerjaFilter === 'Semua'
        ? penugasanData
        : penugasanData.filter((e) => e.pegawai.unitKerja === unitKerjaFilter);
    const countMap = new Map<string, number>();
    entries.forEach((e) => {
      const unit = e.pegawai.unitKerja || 'RBI';
      countMap.set(unit, (countMap.get(unit) || 0) + 1);
    });
    const labels = unitKerjaFilter === 'Semua' ? unitOptions : [unitKerjaFilter];
    return labels.map((u) => ({ label: u, value: countMap.get(u) || 0 }));
  }, [penugasanData, unitKerjaFilter, unitOptions]);

  return (
    <div className={embedded ? 'space-y-4' : 'p-2 sm:p-4 max-w-7xl mx-auto space-y-4'}>
      {/* Header Ringkas */}
      <div
        className={`flex flex-col sm:flex-row sm:items-center gap-3 ${
          embedded ? 'justify-end' : 'justify-between px-1 pt-1'
        }`}
      >
        {!embedded && (
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#5A81FA] text-white flex items-center justify-center shadow-sm shadow-[#5A81FA]/25 shrink-0">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900 tracking-tight">
                Rekap Penugasan Pegawai
              </h1>
              <p className="text-xs text-slate-400">
                Monitoring jadwal, beban tugas, dan arsip penugasan pegawai.
              </p>
            </div>
          </div>
        )}

        <div className="flex flex-col items-stretch gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <select
                aria-label="Filter bulan"
                value={bulan}
                onChange={(e) =>
                  setBulan(e.target.value === 'Semua' ? 'Semua' : Number(e.target.value))
                }
                className="appearance-none bg-white rounded-2xl px-4 py-2 pr-8 text-xs font-semibold text-slate-600 shadow-[0_4px_16px_-6px_rgba(90,129,250,0.1)] focus:ring-2 focus:ring-[#5A81FA]/25 focus:outline-none cursor-pointer"
              >
                <option value="Semua">Semua Bulan</option>
                <option value="1">Januari</option>
                <option value="2">Februari</option>
                <option value="3">Maret</option>
                <option value="4">April</option>
                <option value="5">Mei</option>
                <option value="6">Juni</option>
                <option value="7">Juli</option>
                <option value="8">Agustus</option>
                <option value="9">September</option>
                <option value="10">Oktober</option>
                <option value="11">November</option>
                <option value="12">Desember</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            </div>

            <div className="relative">
              <select
                aria-label="Filter tahun"
                value={tahun}
                onChange={(e) => setTahun(Number(e.target.value))}
                className="appearance-none bg-white rounded-2xl px-4 py-2 pr-8 text-xs font-semibold text-slate-600 shadow-[0_4px_16px_-6px_rgba(90,129,250,0.1)] focus:ring-2 focus:ring-[#5A81FA]/25 focus:outline-none cursor-pointer"
              >
                {[2024, 2025, 2026, 2027].map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            </div>

            <button
              type="button"
              onClick={() => setIsRekapModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-[0_4px_16px_-6px_rgba(90,129,250,0.1)] hover:bg-slate-50 transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#5A81FA]" />
              <span>Unduh</span>
            </button>
          </div>

          {canInputManual && (
            <button
              type="button"
              onClick={() => {
                setManualPrefill({});
                setIsInputManualOpen(true);
              }}
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#5A81FA] px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-[0_8px_20px_-6px_rgba(90,129,250,0.45)] hover:bg-[#466BE0] active:scale-[0.99] transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Input Penugasan Manual</span>
            </button>
          )}
        </div>
      </div>

      {/* Bar Cek Jadwal Pegawai */}
      {canInputManual && (
        <CekKetersediaanPegawaiPanel
          tasks={tasks}
          pegawaiList={pegawaiList}
          onAssignPegawai={({ pegawaiId, tanggalMulai, tanggalSelesai, jamMulai, jamSelesai }) => {
            setManualPrefill({
              pegawaiIds: [pegawaiId],
              tanggalMulai,
              tanggalSelesai,
              jamMulai,
              jamSelesai,
            });
            setIsInputManualOpen(true);
          }}
          onSelectSchedule={(pegawai, task) => {
            setSubTab('tabelrekap');
            setStatusScope('AKTIF');
            const taskYear = Number(task.tanggalMulai?.slice(0, 4));
            if (taskYear && taskYear !== tahun) {
              setTahun(taskYear);
            }
            setBulan('Semua');
            openPegawaiDetail(pegawai.nama);
            requestAnimationFrame(() => {
              rincianCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            });
          }}
        />
      )}

      {/* Kartu Utama */}
      <div
        ref={rincianCardRef}
        className="bg-white rounded-3xl shadow-[0_6px_24px_-8px_rgba(90,129,250,0.08)] p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap bg-[#F5F7FB] p-1 rounded-2xl w-full lg:w-fit">
            {SUB_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setSubTab(tab.key);
                  setSelectedPegawaiNama(null);
                }}
                className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                  subTab === tab.key
                    ? 'bg-[#5A81FA] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {!embedded && (
              <div className="inline-flex bg-[#F5F7FB] p-1 rounded-2xl">
                <button
                  type="button"
                  onClick={() => setStatusScope('AKTIF')}
                  className={`px-3 py-1.5 text-[11px] font-semibold rounded-xl transition cursor-pointer ${
                    statusScope === 'AKTIF'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Semua Aktif
                </button>
                <button
                  type="button"
                  onClick={() => setStatusScope('SELESAI')}
                  className={`px-3 py-1.5 text-[11px] font-semibold rounded-xl transition cursor-pointer ${
                    statusScope === 'SELESAI'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Selesai Lapor
                </button>
              </div>
            )}

            {subTab === 'jabatan' && (
              <select
                value={jabatanFilter}
                onChange={(e) => setJabatanFilter(e.target.value)}
                className="rounded-2xl bg-[#F5F7FB] px-3.5 py-2 text-xs font-semibold text-slate-700 outline-none focus:bg-white focus:ring-2 focus:ring-[#5A81FA]/25"
              >
                <option value="Semua">Semua Jabatan</option>
                {jabatanOptions.map((j) => (
                  <option key={j} value={j}>
                    {j}
                  </option>
                ))}
              </select>
            )}

            {subTab === 'unitkerja' && (
              <select
                value={unitKerjaFilter}
                onChange={(e) => setUnitKerjaFilter(e.target.value)}
                className="rounded-2xl bg-[#F5F7FB] px-3.5 py-2 text-xs font-semibold text-slate-700 outline-none focus:bg-white focus:ring-2 focus:ring-[#5A81FA]/25"
              >
                <option value="Semua">Semua Unit Kerja</option>
                {unitOptions.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* a. Ringkasan Pegawai (atau Rincian Pegawai saat Nama Diklik) */}
        {subTab === 'tabelrekap' && (
          selectedPegawaiNama ? (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl bg-[#F8FAFD] px-4 py-3 border border-slate-100">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setSelectedPegawaiNama(null)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Kembali</span>
                  </button>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Rincian Penugasan: {selectedPegawaiNama}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      {detailedRows.length} penugasan ditemukan pada periode aktif.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Cari kegiatan atau tempat..."
                      className="rounded-xl bg-white border border-slate-200 pl-8 pr-3 py-1.5 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/25"
                    />
                  </div>
                  <select
                    aria-label="Filter pembiayaan rincian"
                    value={pembiayaanFilter}
                    onChange={(e) => setPembiayaanFilter(e.target.value)}
                    className="rounded-xl bg-white border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/25"
                  >
                    <option value="Semua">Semua Pembiayaan</option>
                    <option value="DIPA">DIPA</option>
                    <option value="PENYELENGGARA">Penyelenggara</option>
                    <option value="LAINNYA">Lainnya</option>
                    <option value="UNSET">Belum Diisi (-)</option>
                  </select>
                </div>
              </div>

              {detailedRows.length === 0 ? (
                <div className="rounded-2xl bg-[#F8FAFD] px-5 py-12 text-center text-xs text-slate-400">
                  Belum ada data penugasan yang sesuai dengan filter.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-slate-100">
                  <table className="w-full min-w-[920px] text-left border-collapse">
                    <thead>
                      <tr className="bg-[#F8FAFD] border-b border-slate-100 text-[11px]">
                        <th className="py-3 px-3.5 w-12">
                          <SortableHeader
                            label="No"
                            sortKey="no"
                            activeKey={sortKey}
                            direction={sortDir}
                            onSort={handleSort}
                          />
                        </th>
                        <th className="py-3 px-3.5">
                          <SortableHeader
                            label="Nama"
                            sortKey="nama"
                            activeKey={sortKey}
                            direction={sortDir}
                            onSort={handleSort}
                          />
                        </th>
                        <th className="py-3 px-3.5">
                          <SortableHeader
                            label="NIP"
                            sortKey="nip"
                            activeKey={sortKey}
                            direction={sortDir}
                            onSort={handleSort}
                          />
                        </th>
                        <th className="py-3 px-3.5">
                          <SortableHeader
                            label="Jabatan"
                            sortKey="jabatan"
                            activeKey={sortKey}
                            direction={sortDir}
                            onSort={handleSort}
                          />
                        </th>
                        <th className="py-3 px-3.5">
                          <SortableHeader
                            label="Tanggal Penugasan"
                            sortKey="tanggal"
                            activeKey={sortKey}
                            direction={sortDir}
                            onSort={handleSort}
                          />
                        </th>
                        <th className="py-3 px-3.5">
                          <SortableHeader
                            label="Kegiatan"
                            sortKey="kegiatan"
                            activeKey={sortKey}
                            direction={sortDir}
                            onSort={handleSort}
                          />
                        </th>
                        <th className="py-3 px-3.5">
                          <SortableHeader
                            label="Tempat"
                            sortKey="tempat"
                            activeKey={sortKey}
                            direction={sortDir}
                            onSort={handleSort}
                          />
                        </th>
                        <th className="py-3 px-3.5">
                          <SortableHeader
                            label="Pembiayaan"
                            sortKey="pembiayaan"
                            activeKey={sortKey}
                            direction={sortDir}
                            onSort={handleSort}
                          />
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {detailedRows.map((row, idx) => {
                        const statusMeta = formatStatusBadge(row.suratTugas.status);
                        const hasDraftFile = isSafeFileUrl(row.suratTugas.fileDraftUrl);
                        return (
                          <tr
                            key={`${row.suratTugas.id}-${row.pegawai.id || row.pegawai.nip}-${idx}`}
                            onClick={() => {
                              const prefix = getAdminBasePath(user?.role);
                              if (row.suratTugas.status === 'SURAT_TERBIT') {
                                const folderKey =
                                  row.pegawai.id || row.pegawai.nip || row.pegawai.nama;
                                navigate(
                                  `${prefix}/arsip?folder=${encodeURIComponent(folderKey)}&id=${encodeURIComponent(row.suratTugas.id)}`,
                                );
                              } else {
                                navigate(`${prefix}/arsip`);
                              }
                            }}
                            title="Klik untuk membuka arsip penugasan ini"
                            className="hover:bg-[#F8FAFD] transition-colors align-top cursor-pointer"
                          >
                            <td className="py-3.5 px-3.5 font-mono text-slate-400 font-bold">
                              {idx + 1}
                            </td>
                            <td className="py-3.5 px-3.5 font-bold text-slate-900">
                              {row.pegawai.nama}
                            </td>
                            <td className="py-3.5 px-3.5 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                              {row.pegawai.nip || '-'}
                            </td>
                            <td className="py-3.5 px-3.5 text-slate-600 max-w-[160px]">
                              {row.pegawai.jabatan || '-'}
                            </td>
                            <td className="py-3.5 px-3.5 whitespace-nowrap">
                              <p className="font-semibold text-slate-800">
                                {row.suratTugas.tanggalMulai}
                                {row.suratTugas.tanggalSelesai &&
                                row.suratTugas.tanggalSelesai !== row.suratTugas.tanggalMulai
                                  ? ` s/d ${row.suratTugas.tanggalSelesai}`
                                  : ''}
                              </p>
                              <p className="text-[11px] text-slate-400 mt-0.5">
                                {formatJamRange(row.suratTugas.jamMulai, row.suratTugas.jamSelesai)}
                              </p>
                            </td>
                            <td className="py-3.5 px-3.5 max-w-[260px]">
                              <p className="font-semibold text-slate-800 leading-snug">
                                {row.suratTugas.perihal}
                              </p>
                              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${statusMeta.className}`}
                                >
                                  {statusMeta.label}
                                </span>
                                {hasDraftFile ? (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      downloadFileUrl(
                                        row.suratTugas.fileDraftUrl,
                                        row.suratTugas.fileDraftNama ||
                                          `${row.suratTugas.nomorSurat}.pdf`,
                                      );
                                    }}
                                    className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-[#5A81FA] hover:bg-blue-100 transition cursor-pointer"
                                  >
                                    <FileDown className="h-3 w-3" />
                                    <span>Berkas</span>
                                  </button>
                                ) : (row.suratTugas.isExternalSinde ||
                                    row.suratTugas.nomorSurat.startsWith('MON-ST/')) ? (
                                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                                    Surat diterbitkan oleh SINDE
                                  </span>
                                ) : null}
                              </div>
                            </td>
                            <td className="py-3.5 px-3.5 text-slate-700 max-w-[190px]">
                              <p className="font-medium text-slate-800">
                                {row.suratTugas.lokasiPenugasan}
                              </p>
                              {row.suratTugas.lokasiSpesifik &&
                                row.suratTugas.lokasiSpesifik !== row.suratTugas.lokasiPenugasan && (
                                  <p className="text-[11px] text-slate-500 mt-0.5">
                                    {row.suratTugas.lokasiSpesifik}
                                  </p>
                                )}
                            </td>
                            <td className="py-3.5 px-3.5 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                  row.suratTugas.sumberBiaya === 'DIPA'
                                    ? 'bg-indigo-50 text-indigo-700'
                                    : row.suratTugas.sumberBiaya === 'PENYELENGGARA'
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : row.suratTugas.sumberBiaya === 'LAINNYA'
                                        ? 'bg-amber-50 text-amber-700'
                                        : 'bg-slate-100 text-slate-500'
                                }`}
                              >
                                {row.pembiayaanLabel}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              {rekapTableData.length === 0 ? (
                <div className="rounded-2xl bg-[#F8FAFD] px-5 py-12 text-center text-xs text-slate-400">
                  Belum ada data penugasan pada periode ini.
                </div>
              ) : (
                <>
                  <TopPegawaiChart
                    items={rekapTableData}
                    totalPenugasan={penugasanData.length}
                    onSelectPegawai={openPegawaiDetail}
                  />

                  <div className="space-y-2">
                    <div className="hidden lg:grid grid-cols-12 gap-4 px-4 text-[11px] font-semibold text-slate-400">
                      <span className="col-span-1">No</span>
                      <span className="col-span-3">Nama Pegawai</span>
                      <span className="col-span-2">Jabatan</span>
                      <span className="col-span-2">Unit Kerja</span>
                      <span className="col-span-2 text-center">Minggu / Bulan Ini</span>
                      <span className="col-span-2 text-right">Total Periode</span>
                    </div>
                    {rekapTableData.map((row, i) => (
                      <button
                        key={`${row.nip}-${row.id}`}
                        type="button"
                        onClick={() => openPegawaiDetail(row.nama)}
                        className="w-full text-left grid grid-cols-1 lg:grid-cols-12 items-start lg:items-center gap-3 rounded-2xl bg-[#F8FAFD] px-4 py-3.5 hover:bg-slate-100/80 transition-colors text-xs sm:text-sm cursor-pointer"
                      >
                        <div className="lg:col-span-1 font-mono text-xs font-bold text-slate-400">
                          #{i + 1}
                        </div>
                        <div className="lg:col-span-3 min-w-0">
                          <p className="font-bold text-slate-900 truncate">{row.nama}</p>
                          <p className="font-mono text-[11px] text-slate-400">{row.nip}</p>
                        </div>
                        <div className="lg:col-span-2 text-xs text-slate-600 truncate">
                          {row.jabatan}
                        </div>
                        <div className="lg:col-span-2">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                              UNIT_COLORS[row.unitKerja]
                                ? `${UNIT_COLORS[row.unitKerja].bg} ${UNIT_COLORS[row.unitKerja].text}`
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {row.unitKerja}
                          </span>
                        </div>
                        <div className="lg:col-span-2 flex lg:justify-center gap-1.5">
                          <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                            Mg: {row.mingguIni}
                          </span>
                          <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                            Bln: {row.bulanIni}
                          </span>
                        </div>
                        <div className="lg:col-span-2 lg:text-right">
                          <span className="inline-flex items-center justify-center px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 font-bold text-xs">
                            {row.total} Tugas
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )
        )}

        {/* b. Grafik Per Unit Kerja (Style seragam dengan Ringkasan Pegawai) */}
        {subTab === 'unitkerja' && (
          <RankedBarChart
            data={unitKerjaChartData}
            totalValue={penugasanData.length}
          />
        )}

        {/* c. Grafik Per Jabatan (Style seragam dengan Ringkasan Pegawai) */}
        {subTab === 'jabatan' && (
          <RankedBarChart
            data={jabatanChartData}
            totalValue={penugasanData.length}
          />
        )}
      </div>

      <UnduhRekapJpModal
        isOpen={isRekapModalOpen}
        tasks={scopedTasks.filter((st) => {
          const matchTahun = st.tanggalMulai.startsWith(String(tahun));
          if (!matchTahun) return false;
          if (bulan === 'Semua') return true;
          const monthStr = st.tanggalMulai.split('-')[1];
          return Number(monthStr) === bulan;
        })}
        pegawaiList={pegawaiList}
        periodeLabel={
          bulan === 'Semua'
            ? `Tahun ${tahun}`
            : `Bulan ${bulan} Tahun ${tahun}`
        }
        onClose={() => setIsRekapModalOpen(false)}
      />

      <InputPenugasanManualModal
        isOpen={isInputManualOpen}
        onClose={() => setIsInputManualOpen(false)}
        onSuccess={() => {
          const basePrefix = user?.role === 'SUPER_ADMIN' ? '/super-admin' : '/admin';
          navigate(`${basePrefix}/arsip`);
        }}
        initialPegawaiIds={manualPrefill.pegawaiIds}
        initialTanggalMulai={manualPrefill.tanggalMulai}
        initialTanggalSelesai={manualPrefill.tanggalSelesai}
        initialJamMulai={manualPrefill.jamMulai}
        initialJamSelesai={manualPrefill.jamSelesai}
      />
    </div>
  );
};
