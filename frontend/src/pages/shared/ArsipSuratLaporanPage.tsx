import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { usePokja } from '@/hooks/usePokja';
import { usePenugasan } from '@/context/PenugasanContext';
import { UNIT_COLORS } from '@/data/dummyData';
import type { AjuanSuratTugas, Pegawai } from '@/types';
import { parseLocalDate } from '@/utils/formatter';
import {
  buildUnitKerjaOptions,
  calculateTaskJP,
  downloadFileUrl,
  getJenisDinas,
  hasLaporan,
  isPegawaiLockedFromTask,
  isTaskBerkelompok,
  type JenisPenugasanFilter,
  matchesJenisPenugasanFilter,
  resolveLivePegawai,
  sortTasksNewestFirst,
} from '@/utils/penugasanHelpers';
import { TaskNewTodayBadge } from '@/components/ui/TaskLaunchTimestampInfo';
import { DashboardAjuanDetailModal } from '@/components/ui/DashboardAjuanDetailModal';
import { CetakSuratTugasModal } from '@/components/ui/CetakSuratTugasModal';
import { ArsipLaporanPreviewModal } from '@/components/penugasan/ArsipLaporanPreviewModal';
import { UnduhRekapJpModal } from '@/components/penugasan/UnduhRekapJpModal';
import { RekapPenugasanPage } from '@/pages/shared/RekapPenugasanPage';
import { PegawaiAvatar } from '@/components/ui/PegawaiAvatar';
import { TableRowActionMenu, type TableRowActionItem } from '@/components/ui/TableRowActionMenu';
import {
  Archive,
  ArrowLeft,
  Download,
  Eye,
  FileText,
  Folder,
  MapPin,
  Printer,
  Search,
  UploadCloud,
} from 'lucide-react';

type ArsipTab = 'SURAT_TERBIT' | 'LAPORAN' | 'BELUM_LAPORAN' | 'REKAP_JP' | 'REKAP_SELESAI';

const getPegawaiKey = (p: Pegawai): string => p.id || p.nip || p.nama;

interface PegawaiFolder {
  key: string;
  pegawai: Pegawai;
  tasks: AjuanSuratTugas[];
  suratCount: number;
  laporanCount: number;
  belumLaporanCount: number;
}

export const ArsipSuratLaporanPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isUserRole = user?.role === 'USER';
  const { tasks: allTasks, myTasks, pegawaiList } = usePenugasan();
  const { pokjas } = usePokja();
  const tasks = useMemo(
    () =>
      isUserRole
        ? myTasks.filter((t) => t.status === 'SURAT_TERBIT')
        : allTasks.filter((t) => t.status !== 'DRAFT'),
    [isUserRole, myTasks, allTasks],
  );

  const initialTabParam = searchParams.get('tab');
  const [viewMode, setViewMode] = useState<'FOLDER' | 'SEMUA'>(
    initialTabParam === 'belum-laporan' || (initialTabParam === 'rekap-selesai' && !isUserRole)
      ? 'SEMUA'
      : 'FOLDER',
  );
  const [selectedPegawaiKey, setSelectedPegawaiKey] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ArsipTab>(
    initialTabParam === 'rekap-jp' && isUserRole
      ? 'REKAP_JP'
      : initialTabParam === 'rekap-selesai' && !isUserRole
        ? 'REKAP_SELESAI'
        : initialTabParam === 'laporan'
          ? 'LAPORAN'
          : initialTabParam === 'belum-laporan'
            ? 'BELUM_LAPORAN'
            : 'SURAT_TERBIT',
  );
  const [selectedUnit, setSelectedUnit] = useState<string>('ALL');
  const [jenisFilter, setJenisFilter] = useState<JenisPenugasanFilter>('ALL');
  const [selectedTahun, setSelectedTahun] = useState<string>(() => String(new Date().getFullYear()));
  const [selectedBulan, setSelectedBulan] = useState<string>('ALL');
  const [selectedJenisDinas, setSelectedJenisDinas] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedAjuan, setSelectedAjuan] = useState<AjuanSuratTugas | null>(null);
  const [activeRowId, setActiveRowId] = useState<string | null>(null);
  const [suratToPrint, setSuratToPrint] = useState<AjuanSuratTugas | null>(null);
  const [previewLaporan, setPreviewLaporan] = useState<AjuanSuratTugas | null>(null);
  const [isRekapModalOpen, setIsRekapModalOpen] = useState(false);

  const unitOptions = useMemo(
    () =>
      buildUnitKerjaOptions(pokjas, [
        ...pegawaiList.map((p) => p.unitKerja),
        ...tasks.map((t) => t.unitKerja),
      ])
        .map((u) => u.kode)
        .sort((a, b) => a.localeCompare(b, 'id')),
    [pokjas, pegawaiList, tasks],
  );

  const tahunOptions = useMemo(() => {
    const years = new Set<number>([new Date().getFullYear()]);
    tasks.forEach((t) => {
      const d = parseLocalDate(t.tanggalMulai);
      if (d) years.add(d.getFullYear());
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [tasks]);

  const jenisFilteredTasks = useMemo(
    () => tasks.filter((t) => matchesJenisPenugasanFilter(t, jenisFilter)),
    [tasks, jenisFilter],
  );

  const pegawaiFolders = useMemo<PegawaiFolder[]>(() => {
    const map = new Map<string, PegawaiFolder>();

    jenisFilteredTasks.forEach((t) => {
      if (t.status !== 'SURAT_TERBIT' && !hasLaporan(t)) return;
      const involved = t.pegawaiDitugaskan.length > 0 ? t.pegawaiDitugaskan : [t.pengaju];
      const seenInTask = new Set<string>();
      involved.forEach((rawPegawai) => {
        const p = resolveLivePegawai(rawPegawai, pegawaiList);
        if (isPegawaiLockedFromTask(p)) return;
        const key = getPegawaiKey(p);
        if (seenInTask.has(key)) return;
        seenInTask.add(key);
        const existing = map.get(key);
        const isBelumLaporan = t.status === 'SURAT_TERBIT' && !hasLaporan(t);
        if (existing) {
          existing.tasks.push(t);
          if (t.status === 'SURAT_TERBIT') existing.suratCount += 1;
          if (hasLaporan(t)) existing.laporanCount += 1;
          if (isBelumLaporan) existing.belumLaporanCount += 1;
        } else {
          map.set(key, {
            key,
            pegawai: p,
            tasks: [t],
            suratCount: t.status === 'SURAT_TERBIT' ? 1 : 0,
            laporanCount: hasLaporan(t) ? 1 : 0,
            belumLaporanCount: isBelumLaporan ? 1 : 0,
          });
        }
      });
    });

    let list = Array.from(map.values()).sort((a, b) =>
      a.pegawai.nama.localeCompare(b.pegawai.nama, 'id'),
    );

    if (selectedUnit !== 'ALL') {
      list = list.filter((f) =>
        f.pegawai.unitKerja
          ? f.pegawai.unitKerja === selectedUnit
          : f.tasks.some((t) => t.unitKerja === selectedUnit),
      );
    }

    if (!searchQuery.trim()) return list;
    const q = searchQuery.toLowerCase();
    return list.filter(
      (f) =>
        f.pegawai.nama.toLowerCase().includes(q) ||
        (f.pegawai.nip || '').toLowerCase().includes(q) ||
        (f.pegawai.unitKerja || '').toLowerCase().includes(q) ||
        f.tasks.some(
          (t) =>
            t.perihal.toLowerCase().includes(q) ||
            t.nomorSurat.toLowerCase().includes(q),
        ),
    );
  }, [jenisFilteredTasks, pegawaiList, selectedUnit, searchQuery]);

  const activeFolder = useMemo(
    () =>
      selectedPegawaiKey
        ? pegawaiFolders.find((f) => f.key === selectedPegawaiKey) || null
        : null,
    [pegawaiFolders, selectedPegawaiKey],
  );

  const scopedTasks = useMemo(() => {
    if (!isUserRole && viewMode === 'FOLDER' && activeFolder) {
      return activeFolder.tasks;
    }
    if (selectedUnit !== 'ALL') {
      return jenisFilteredTasks.filter((t) => t.unitKerja === selectedUnit);
    }
    return jenisFilteredTasks;
  }, [isUserRole, viewMode, activeFolder, jenisFilteredTasks, selectedUnit]);

  const stats = useMemo(() => {
    const total = scopedTasks.length;
    const suratTerbit = scopedTasks.filter((t) => t.status === 'SURAT_TERBIT').length;
    const adaLaporan = scopedTasks.filter(hasLaporan).length;
    const belumLaporan = scopedTasks.filter((t) => t.status === 'SURAT_TERBIT' && !hasLaporan(t)).length;
    return { total, suratTerbit, adaLaporan, belumLaporan };
  }, [scopedTasks]);

  const filteredTasks = useMemo(() => {
    return sortTasksNewestFirst(
      scopedTasks.filter((t) => {
        if (activeTab === 'SURAT_TERBIT' && t.status !== 'SURAT_TERBIT') return false;
        if (activeTab === 'LAPORAN' && !hasLaporan(t)) return false;
        if (activeTab === 'BELUM_LAPORAN' && (t.status !== 'SURAT_TERBIT' || hasLaporan(t))) return false;
        if (activeTab === 'REKAP_JP') {
          const mulaiDate = parseLocalDate(t.tanggalMulai);
          if (selectedTahun !== 'ALL' && (!mulaiDate || mulaiDate.getFullYear().toString() !== selectedTahun)) {
            return false;
          }
          if (selectedBulan !== 'ALL' && (!mulaiDate || (mulaiDate.getMonth() + 1).toString() !== selectedBulan)) {
            return false;
          }
          if (selectedJenisDinas !== 'ALL' && getJenisDinas(t.lokasiPenugasan) !== selectedJenisDinas) {
            return false;
          }
        }
        if (selectedUnit !== 'ALL' && t.unitKerja !== selectedUnit) return false;

        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const pegawaiMatch = t.pegawaiDitugaskan.some((p) => p.nama.toLowerCase().includes(q));
          return (
            t.perihal.toLowerCase().includes(q) ||
            t.nomorSurat.toLowerCase().includes(q) ||
            t.pengaju.nama.toLowerCase().includes(q) ||
            (t.lokasiPenugasan || '').toLowerCase().includes(q) ||
            pegawaiMatch
          );
        }
        return true;
      }),
    );
  }, [scopedTasks, activeTab, selectedUnit, selectedTahun, selectedBulan, selectedJenisDinas, searchQuery]);

  const totalRekapJP = useMemo(
    () => filteredTasks.reduce((sum, t) => sum + calculateTaskJP(t.tanggalMulai, t.tanggalSelesai), 0),
    [filteredTasks],
  );

  const getStatusBadge = (status: AjuanSuratTugas['status']) => {
    if (status === 'SURAT_TERBIT') {
      return { label: 'Surat Terbit', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200/70' };
    }
    if (status === 'DITOLAK') {
      return { label: 'Ditolak', cls: 'bg-rose-50 text-rose-700 border-rose-200/70' };
    }
    if (status === 'DRAFT') {
      return { label: 'Draft', cls: 'bg-slate-100 text-slate-700 border-slate-200' };
    }
    return { label: 'Diproses', cls: 'bg-amber-50 text-amber-700 border-amber-200/70' };
  };

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-2xl bg-[#29226D] text-white flex items-center justify-center shadow-sm shadow-[#29226D]/25 shrink-0">
          <Archive className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-lg font-bold text-slate-900 tracking-tight">Arsip Surat &amp; Laporan</h1>
          <p className="text-xs text-slate-400">Kelola surat tugas resmi, progres laporan, dan cetak dokumen SPT.</p>
        </div>
      </div>

      {/* Ringkasan 4 Kartu Kompak di Bawah Header */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="rounded-3xl bg-white px-5 py-4 shadow-[0_6px_20px_-6px_rgba(41,34,109,0.08)] flex items-center gap-3.5">
          <span className="h-3 w-3 rounded-full bg-slate-400 shrink-0" />
          <div>
            <p className="text-xs font-semibold text-slate-400 leading-none">Total</p>
            <p className="text-xl font-extrabold text-slate-900 mt-1.5 leading-none">{stats.total}</p>
          </div>
        </div>
        <div className="rounded-3xl bg-white px-5 py-4 shadow-[0_6px_20px_-6px_rgba(41,34,109,0.08)] flex items-center gap-3.5">
          <span className="h-3 w-3 rounded-full bg-emerald-500 shrink-0" />
          <div>
            <p className="text-xs font-semibold text-slate-400 leading-none">Terbit</p>
            <p className="text-xl font-extrabold text-slate-900 mt-1.5 leading-none">{stats.suratTerbit}</p>
          </div>
        </div>
        <div className="rounded-3xl bg-white px-5 py-4 shadow-[0_6px_20px_-6px_rgba(41,34,109,0.08)] flex items-center gap-3.5">
          <span className="h-3 w-3 rounded-full bg-[#29226D] shrink-0" />
          <div>
            <p className="text-xs font-semibold text-slate-400 leading-none">Dilaporkan</p>
            <p className="text-xl font-extrabold text-slate-900 mt-1.5 leading-none">{stats.adaLaporan}</p>
          </div>
        </div>
        <div className="rounded-3xl bg-white px-5 py-4 shadow-[0_6px_20px_-6px_rgba(41,34,109,0.08)] flex items-center gap-3.5">
          <span className="h-3 w-3 rounded-full bg-[#F59E0B] shrink-0" />
          <div>
            <p className="text-xs font-semibold text-slate-400 leading-none">Belum Lapor</p>
            <p className="text-xl font-extrabold text-amber-600 mt-1.5 leading-none">{stats.belumLaporan}</p>
          </div>
        </div>
      </div>

      {/* Bar Pencarian & Filter Mengambang (seragam dengan Dashboard) */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder={
              !isUserRole && viewMode === 'FOLDER' && !activeFolder
                ? 'Cari nama pegawai, NIP, atau nomor surat...'
                : 'Cari nomor surat, perihal, nama pegawai, atau lokasi...'
            }
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-2xl bg-white pl-11 pr-4 py-2.5 text-xs sm:text-sm text-slate-700 placeholder:text-slate-400 shadow-[0_4px_16px_-6px_rgba(41,34,109,0.1)] focus:outline-none focus:ring-2 focus:ring-[#29226D]/25"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter jenis penugasan"
            value={jenisFilter}
            onChange={(e) => {
              setJenisFilter(e.target.value as JenisPenugasanFilter);
              setSelectedPegawaiKey(null);
            }}
            className="rounded-2xl bg-white px-4 py-2.5 text-xs font-semibold text-slate-600 shadow-[0_4px_16px_-6px_rgba(41,34,109,0.1)] focus:outline-none focus:ring-2 focus:ring-[#29226D]/25 cursor-pointer"
          >
            <option value="ALL">Semua Jenis</option>
            <option value="INDIVIDU">Individu (1 Orang)</option>
            <option value="BERKELOMPOK">Berkelompok (&gt;1 Orang)</option>
          </select>

          <select
            value={selectedUnit}
            onChange={(e) => {
              setSelectedUnit(e.target.value);
              setSelectedPegawaiKey(null);
            }}
            className="rounded-2xl bg-white px-4 py-2.5 text-xs font-semibold text-slate-600 shadow-[0_4px_16px_-6px_rgba(41,34,109,0.1)] focus:outline-none focus:ring-2 focus:ring-[#29226D]/25 cursor-pointer"
          >
            <option value="ALL">Semua Unit</option>
            {unitOptions.map((unit) => (
              <option key={unit} value={unit}>
                {unit}
              </option>
            ))}
          </select>

          {!isUserRole && (
            <div className="inline-flex items-center gap-1 rounded-2xl bg-white p-1 shadow-[0_4px_16px_-6px_rgba(41,34,109,0.1)]">
              <button
                type="button"
                onClick={() => setViewMode('FOLDER')}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  viewMode === 'FOLDER'
                    ? 'bg-[#29226D] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Folder Pegawai
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewMode('SEMUA');
                  setSelectedPegawaiKey(null);
                }}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  viewMode === 'SEMUA'
                    ? 'bg-[#29226D] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Semua Data
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Kartu Utama Berisi Tab + Daftar Baris Floating */}
      <div className="rounded-3xl bg-white p-5 sm:p-6 shadow-[0_6px_24px_-8px_rgba(41,34,109,0.08)] space-y-5">
        {!isUserRole && viewMode === 'FOLDER' && activeFolder && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#F5F7FB] px-4 py-2.5">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSelectedPegawaiKey(null)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-[#29226D] shadow-xs hover:bg-[#29226D] hover:text-white transition cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Semua Folder
              </button>
              <div className="flex items-center gap-2">
                <Folder className="h-4 w-4 text-[#29226D]" />
                <span className="text-sm font-bold text-slate-900">{activeFolder.pegawai.nama}</span>
                {activeFolder.pegawai.unitKerja && (
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold text-[#29226D]">
                    {activeFolder.pegawai.unitKerja}
                  </span>
                )}
              </div>
            </div>
            <span className="text-xs text-slate-500">
              {activeFolder.suratCount} Surat • {activeFolder.laporanCount} Laporan
            </span>
          </div>
        )}

        {(!isUserRole && viewMode === 'FOLDER' && !activeFolder) ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Folder className="h-4 w-4 text-[#29226D]" />
              <h2 className="text-sm font-bold text-slate-900">
                Folder Arsip per Pegawai ({pegawaiFolders.length})
              </h2>
            </div>
            <span className="rounded-full bg-[#F5F7FB] px-3 py-1 text-xs font-medium text-slate-500">
              Klik folder untuk membuka arsip per pegawai
            </span>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-[#F5F7FB] p-1">
                {[
                  { key: 'SURAT_TERBIT' as ArsipTab, label: `Surat Penugasan (${stats.suratTerbit})` },
                  { key: 'LAPORAN' as ArsipTab, label: `Laporan Hasil (${stats.adaLaporan})` },
                  { key: 'BELUM_LAPORAN' as ArsipTab, label: `Belum Ada Laporan (${stats.belumLaporan})` },
                  ...(isUserRole
                    ? [{ key: 'REKAP_JP' as ArsipTab, label: 'Rekap Beban (JP)' }]
                    : [{ key: 'REKAP_SELESAI' as ArsipTab, label: 'Rekap Selesai' }]),
                ].map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      activeTab === tab.key
                        ? 'bg-[#29226D] text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <span className="rounded-full bg-[#F5F7FB] px-3 py-1 text-xs font-semibold text-[#29226D]">
                {filteredTasks.length} Dokumen
              </span>
            </div>

            {activeTab === 'REKAP_JP' && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Filter tahun rekap"
                    value={selectedTahun}
                    onChange={(e) => setSelectedTahun(e.target.value)}
                    className="rounded-xl bg-[#F5F7FB] px-3.5 py-2 text-xs font-semibold text-slate-600 focus:outline-none focus:ring-2 focus:ring-[#29226D]/25 cursor-pointer"
                  >
                    {tahunOptions.map((tahun) => (
                      <option key={tahun} value={String(tahun)}>
                        Tahun {tahun}
                      </option>
                    ))}
                    <option value="ALL">Semua Tahun</option>
                  </select>
                  <select
                    aria-label="Filter bulan rekap"
                    value={selectedBulan}
                    onChange={(e) => setSelectedBulan(e.target.value)}
                    className="rounded-xl bg-[#F5F7FB] px-3.5 py-2 text-xs font-semibold text-slate-600 focus:outline-none focus:ring-2 focus:ring-[#29226D]/25 cursor-pointer"
                  >
                    <option value="ALL">Semua Bulan</option>
                    {[
                      'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
                      'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
                    ].map((bln, i) => (
                      <option key={bln} value={(i + 1).toString()}>{bln}</option>
                    ))}
                  </select>
                  <select
                    aria-label="Filter jenis dinas"
                    value={selectedJenisDinas}
                    onChange={(e) => setSelectedJenisDinas(e.target.value)}
                    className="rounded-xl bg-[#F5F7FB] px-3.5 py-2 text-xs font-semibold text-slate-600 focus:outline-none focus:ring-2 focus:ring-[#29226D]/25 cursor-pointer"
                  >
                    <option value="ALL">Semua Jenis Dinas</option>
                    <option value="Dalam">Dalam Kota</option>
                    <option value="Luar">Dinas Luar</option>
                    <option value="Daring">Daring</option>
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="rounded-xl bg-[#29226D]/10 px-3.5 py-2 text-xs font-bold text-[#29226D]">
                    Total Beban: {totalRekapJP} JP
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsRekapModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#29226D] px-4 py-2 text-xs font-bold text-white hover:bg-[#1f1957] transition cursor-pointer shadow-xs"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Cetak / Unduh Rekap</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {!isUserRole && viewMode === 'FOLDER' && !activeFolder ? (
          <div>
            {pegawaiFolders.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {pegawaiFolders.map((folder) => {
                  const unitColor =
                    (folder.pegawai.unitKerja && UNIT_COLORS[folder.pegawai.unitKerja]) || {
                      bg: 'bg-slate-100',
                      text: 'text-slate-700',
                    };
                  return (
                    <button
                      key={folder.key}
                      type="button"
                      onClick={() => setSelectedPegawaiKey(folder.key)}
                      className="group text-left rounded-2xl bg-[#F8FAFD] p-4 hover:bg-[#29226D] hover:text-white hover:shadow-[0_14px_30px_-10px_rgba(41,34,109,0.45)] transition-all cursor-pointer flex items-start gap-3.5"
                    >
                      <div className="w-11 h-11 rounded-2xl bg-white text-[#29226D] flex items-center justify-center shrink-0 shadow-xs group-hover:bg-white/15 group-hover:text-amber-300 transition-colors">
                        <Folder className="h-5 w-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-slate-900 group-hover:text-white truncate">
                          {folder.pegawai.nama}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          {folder.pegawai.unitKerja && (
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold group-hover:bg-white/15 group-hover:text-white ${unitColor.bg} ${unitColor.text}`}>
                              {folder.pegawai.unitKerja}
                            </span>
                          )}
                          {folder.pegawai.nip && folder.pegawai.nip !== '-' && (
                            <span className="text-[11px] font-mono text-slate-400 group-hover:text-indigo-200">
                              {folder.pegawai.nip}
                            </span>
                          )}
                        </div>
                        <p className="mt-2.5 text-xs font-semibold text-slate-600 group-hover:text-indigo-100 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                          <span className="text-[#29226D] group-hover:text-white">{folder.suratCount} Surat</span>
                          <span className="opacity-40">•</span>
                          <span className="text-emerald-600 group-hover:text-emerald-300">{folder.laporanCount} Laporan</span>
                          {folder.belumLaporanCount > 0 && (
                            <>
                              <span className="opacity-40">•</span>
                              <span className="text-amber-600 group-hover:text-amber-300">{folder.belumLaporanCount} Belum Lapor</span>
                            </>
                          )}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-2xl bg-[#F8FAFD] py-12 text-center text-slate-500">
                <Folder className="mx-auto h-9 w-9 text-slate-300 mb-2" />
                <p className="font-semibold text-sm">Belum ada folder pegawai yang sesuai</p>
                <p className="text-xs text-slate-400 mt-1">Ubah filter unit atau kata kunci pencarian.</p>
              </div>
            )}
          </div>
        ) : activeTab === 'REKAP_SELESAI' ? (
          <RekapPenugasanPage embedded />
        ) : (
          <div className="space-y-3">
            {/* Header Kolom Bersih */}
            <div className="hidden lg:grid grid-cols-12 gap-4 px-4 text-[11px] font-semibold text-slate-400">
              <span className="col-span-6">Surat &amp; Perihal</span>
              <span className="col-span-4">Jadwal &amp; Lokasi</span>
              <span className="col-span-2 text-right">
                {activeTab === 'LAPORAN' ? 'Laporan & Aksi' : 'Status & Aksi'}
              </span>
            </div>

            <div className="space-y-2.5">
              {filteredTasks.map((t, index) => {
                const unitColor = UNIT_COLORS[t.unitKerja] || { bg: 'bg-slate-100', text: 'text-slate-800' };
                const badge = getStatusBadge(t.status);
                const isSelected = activeRowId ? activeRowId === t.id : index === 0;

                return (
                  <div
                    key={t.id}
                    onClick={() => {
                      setActiveRowId(t.id);
                      setSelectedAjuan(t);
                    }}
                    className={`grid grid-cols-1 lg:grid-cols-12 items-start lg:items-center gap-3 rounded-2xl px-4 py-3.5 transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#29226D] text-white shadow-[0_14px_30px_-10px_rgba(41,34,109,0.55)]'
                        : 'bg-[#F8FAFD] text-slate-700 hover:bg-slate-100/80'
                    }`}
                  >
                    <div className="lg:col-span-6 flex items-start gap-3 min-w-0">
                      <PegawaiAvatar
                        nama={t.pegawaiDitugaskan[0]?.nama || t.pengaju.nama}
                        src={t.pegawaiDitugaskan[0]?.fotoAvatar}
                        className="w-9 h-9 shrink-0 mt-0.5"
                        textClassName="text-xs"
                      />
                      <div className="min-w-0 flex-1">
                        <p className={`text-xs sm:text-sm font-bold line-clamp-1 ${isSelected ? 'text-white' : 'text-slate-900'}`}>
                          {t.perihal}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className={`font-mono font-bold ${isSelected ? 'text-amber-300' : 'text-[#29226D]'}`}>
                            {t.nomorSurat}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${isSelected ? 'bg-white/15 text-white' : `${unitColor.bg} ${unitColor.text}`}`}>
                            {t.unitKerja}
                          </span>
                          {isTaskBerkelompok(t) && (
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${isSelected ? 'bg-white/15 text-amber-200' : 'bg-[#29226D]/10 text-[#29226D]'}`}>
                              Tim ({t.pegawaiDitugaskan.length})
                            </span>
                          )}
                          {activeTab === 'REKAP_JP' && (
                            <>
                              {(() => {
                                const jenisDinas = getJenisDinas(t.lokasiPenugasan);
                                const jenisLabel =
                                  jenisDinas === 'Luar'
                                    ? 'Dinas Luar'
                                    : jenisDinas === 'Daring'
                                      ? 'Daring'
                                      : 'Dalam Kota';
                                return (
                                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    isSelected
                                      ? 'bg-amber-400/20 text-amber-200'
                                      : jenisDinas === 'Luar'
                                        ? 'bg-amber-50 text-amber-700'
                                        : 'bg-sky-50 text-sky-700'
                                  }`}>
                                    {jenisLabel}
                                  </span>
                                );
                              })()}
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                isSelected ? 'bg-white/15 text-white' : 'bg-[#29226D]/10 text-[#29226D]'
                              }`}>
                                {calculateTaskJP(t.tanggalMulai, t.tanggalSelesai)} JP
                              </span>
                            </>
                          )}
                          <TaskNewTodayBadge task={t} inverted={isSelected} />
                        </div>
                      </div>
                    </div>

                    <div className="lg:col-span-4 text-[11px] min-w-0">
                      <p className={`font-semibold whitespace-nowrap ${isSelected ? 'text-white' : 'text-slate-700'}`}>
                        {t.tanggalMulai}
                        {t.tanggalSelesai && t.tanggalSelesai !== t.tanggalMulai ? ` s/d ${t.tanggalSelesai}` : ''}
                      </p>
                      <p className={`mt-0.5 flex items-center gap-1 truncate ${isSelected ? 'text-indigo-200' : 'text-slate-400'}`}>
                        <MapPin className={`h-3 w-3 shrink-0 ${isSelected ? 'text-amber-300' : 'text-rose-400'}`} />
                        <span className="truncate">{t.lokasiPenugasan}</span>
                      </p>
                    </div>

                    <div className="lg:col-span-2 flex items-center justify-end gap-2 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      {activeTab === 'SURAT_TERBIT' ? (
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                            isSelected
                              ? t.status === 'SURAT_TERBIT'
                                ? 'bg-emerald-500/25 text-emerald-200 border-emerald-400/40'
                                : t.status === 'DITOLAK'
                                  ? 'bg-rose-500/25 text-rose-200 border-rose-400/40'
                                  : 'bg-amber-400/20 text-amber-200 border-amber-300/35'
                              : badge.cls
                          }`}
                        >
                          {badge.label}
                        </span>
                      ) : activeTab === 'BELUM_LAPORAN' ? (
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                            isSelected
                              ? 'bg-amber-400/20 text-amber-200 border-amber-300/30'
                              : 'bg-amber-50 text-amber-700 border-amber-200/70'
                          }`}
                        >
                          Belum Lapor
                        </span>
                      ) : activeTab === 'REKAP_JP' ? (
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                            hasLaporan(t)
                              ? isSelected
                                ? 'bg-emerald-500/25 text-emerald-200 border-emerald-400/40'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200/70'
                              : isSelected
                                ? 'bg-amber-400/20 text-amber-200 border-amber-300/30'
                                : 'bg-amber-50 text-amber-700 border-amber-200/70'
                          }`}
                        >
                          {hasLaporan(t) ? 'Sudah Diunggah' : 'Belum Diunggah'}
                        </span>
                      ) : (
                        <span
                          title={t.fileLaporanNama || 'Berkas Laporan'}
                          className={`max-w-[110px] truncate text-[11px] font-semibold ${
                            isSelected ? 'text-emerald-300' : 'text-emerald-700'
                          }`}
                        >
                          {t.fileLaporanNama || 'Laporan'}
                        </span>
                      )}

                      {(() => {
                        const actionItems: TableRowActionItem[] = [];
                        if (activeTab === 'REKAP_JP') {
                          actionItems.push({
                            label: 'Upload Laporan',
                            icon: UploadCloud,
                            variant: 'primary',
                            onClick: () => navigate(`/user/upload-surat?id=${t.id}`),
                          });
                        }
                        if (activeTab !== 'LAPORAN' && t.status === 'SURAT_TERBIT') {
                          actionItems.push({
                            label: 'Lihat Surat',
                            icon: Printer,
                            variant: 'primary',
                            onClick: () => setSuratToPrint(t),
                          });
                        }
                        actionItems.push({
                          label: 'Detail',
                          icon: Eye,
                          onClick: () => setSelectedAjuan(t),
                        });
                        if (activeTab === 'SURAT_TERBIT' && (t.filePerbaikanUrl || t.fileDraftUrl)) {
                          actionItems.push({
                            label: 'Unduh Surat',
                            icon: Download,
                            onClick: () =>
                              downloadFileUrl(
                                t.filePerbaikanUrl || t.fileDraftUrl,
                                t.filePerbaikanNama || t.fileDraftNama || `${t.nomorSurat}.docx`,
                              ),
                          });
                        }
                        if (hasLaporan(t)) {
                          actionItems.push({
                            label: 'Lihat Laporan',
                            icon: Eye,
                            variant: 'emerald',
                            onClick: () => setPreviewLaporan(t),
                          });
                        }
                        return <TableRowActionMenu items={actionItems} />;
                      })()}
                    </div>
                  </div>
                );
              })}

              {filteredTasks.length === 0 && (
                <div className="rounded-2xl bg-[#F8FAFD] px-6 py-12 text-center text-slate-500">
                  <FileText className="mx-auto h-8 w-8 text-slate-300 mb-2" />
                  <p className="font-semibold text-sm">Belum ada arsip yang sesuai</p>
                  <p className="text-xs text-slate-400 mt-1">Ubah filter atau kata kunci pencarian untuk melihat data lain.</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <DashboardAjuanDetailModal
        isOpen={Boolean(selectedAjuan)}
        ajuan={selectedAjuan}
        onClose={() => setSelectedAjuan(null)}
        formatLokasiDisplay={(lokasi) => lokasi}
      />

      <CetakSuratTugasModal
        isOpen={Boolean(suratToPrint)}
        surat={suratToPrint}
        onClose={() => setSuratToPrint(null)}
      />

      <ArsipLaporanPreviewModal
        laporan={previewLaporan}
        onClose={() => setPreviewLaporan(null)}
      />

      <UnduhRekapJpModal
        isOpen={isRekapModalOpen}
        tasks={tasks}
        onClose={() => setIsRekapModalOpen(false)}
      />

    </div>
  );
};

