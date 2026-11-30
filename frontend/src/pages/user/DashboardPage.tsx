import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { isSameDay } from 'date-fns';
import {
  Activity,
  ArrowUpRight,
  BarChart2,
  Check,
  ChevronRight,
  Clock,
  FileText,
  MoreHorizontal,
  Search,
  SlidersHorizontal,
  UploadCloud,
  X,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { usePengajuanCuti } from '@/hooks/usePengajuanCuti';
import { usePenugasan } from '@/context/PenugasanContext';
import { usePresensiStorage } from '@/hooks/usePresensiStorage';
import { DashboardAjuanDetailModal } from '@/components/ui/DashboardAjuanDetailModal';
import { DashboardDataStatusBar } from '@/components/ui/DashboardDataStatusBar';
import { KalenderRekapDinasModal } from '@/components/ui/KalenderRekapDinasModal';
import { PegawaiAvatar } from '@/components/ui/PegawaiAvatar';
import {
  UserMultiRingProgress,
  UserTaskCurveChart,
  UserWeeklyCalendarStrip,
} from '@/components/user/UserDashboardWidgets';
import type { AjuanSuratTugas } from '@/types';
import { formatDate, formatLokasiDisplay, parseLocalDate } from '@/utils/formatter';
import { getPegawaiDinasStats, sortTasksNewestFirst } from '@/utils/penugasanHelpers';

export const DashboardPage = () => {
  const { user } = useAuth();
  const { myTasks: rawTasks } = usePenugasan();
  const tasks = useMemo(
    () => rawTasks.filter((t) => t.status === 'SURAT_TERBIT'),
    [rawTasks],
  );
  const { riwayatPresensi } = usePresensiStorage(user);
  const { cutiList } = usePengajuanCuti();

  const myCutiSummary = useMemo(() => {
    const currentNip = (user?.nip || '').trim();
    const currentNama = (user?.nama || '').trim().toLowerCase();
    const mine = cutiList.filter((item) => {
      if (currentNip && currentNip !== '-' && item.nip.trim() === currentNip) return true;
      return Boolean(currentNama && item.nama.trim().toLowerCase() === currentNama);
    });
    return {
      total: mine.length,
      menunggu: mine.filter((c) => c.status === 'MENUNGGU').length,
      disetujui: mine.filter((c) => c.status === 'DISETUJUI').length,
    };
  }, [cutiList, user]);

  const [chartMode, setChartMode] = useState<'mingguan' | 'bulanan'>('bulanan');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'SURAT_TERBIT' | 'PROSES'>('ALL');
  const [activeRowId, setActiveRowId] = useState<string | null>(null);
  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());

  const [selectedAjuan, setSelectedAjuan] = useState<AjuanSuratTugas | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isKalenderRekapOpen, setIsKalenderRekapOpen] = useState(false);

  const sortedTasks = useMemo(() => sortTasksNewestFirst(tasks), [tasks]);
  const sortedVisibleTasks = useMemo(
    () => sortTasksNewestFirst(rawTasks.filter((t) => t.status !== 'DRAFT')),
    [rawTasks],
  );

  const filteredRecentTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedVisibleTasks
      .filter((item) => {
        if (statusFilter === 'SURAT_TERBIT' && item.status !== 'SURAT_TERBIT') return false;
        if (
          statusFilter === 'PROSES' &&
          item.status !== 'VERIFIKASI_SUBBAGIAN' &&
          item.status !== 'PERSETUJUAN_PIMPINAN'
        ) {
          return false;
        }
        if (!q) return true;
        return (
          item.perihal.toLowerCase().includes(q) ||
          item.nomorSurat.toLowerCase().includes(q) ||
          item.lokasiPenugasan.toLowerCase().includes(q)
        );
      })
      .slice(0, 6);
  }, [sortedVisibleTasks, searchQuery, statusFilter]);

  const effectiveActiveId =
    activeRowId && filteredRecentTasks.some((t) => t.id === activeRowId)
      ? activeRowId
      : (filteredRecentTasks[0]?.id ?? null);

  const persentaseKehadiranReal = useMemo(() => {
    const myAttendance = user?.nip
      ? riwayatPresensi.filter((r) => r.nip === user.nip)
      : riwayatPresensi;
    const hadir = myAttendance.filter((r) => r.status === 'HADIR').length;
    const terlambat = myAttendance.filter((r) => r.status === 'TERLAMBAT').length;
    const izinSakit = myAttendance.filter(
      (r) => r.status === 'IZIN' || r.status === 'SAKIT',
    ).length;
    const alfa = myAttendance.filter((r) => r.status === 'ALFA').length;
    const totalHari = hadir + terlambat + izinSakit + alfa;
    return totalHari > 0 ? Math.round(((hadir + terlambat) / totalHari) * 100) : 0;
  }, [riwayatPresensi, user]);

  const draftApprovalCount = useMemo(
    () =>
      rawTasks.filter(
        (t) => t.status === 'VERIFIKASI_SUBBAGIAN' || t.status === 'PERSETUJUAN_PIMPINAN',
      ).length,
    [rawTasks],
  );

  const taskProgress = useMemo(() => {
    const total = tasks.length;
    const selesai = tasks.filter((t) =>
      Boolean(t.fileLaporanUrl || t.fileLaporanNama || t.tanggalLaporan),
    ).length;
    const terbit = tasks.filter((t) => t.status === 'SURAT_TERBIT').length;
    return { total, selesai, terbit };
  }, [tasks]);

  const belumLaporanTasks = useMemo(
    () =>
      sortedTasks.filter(
        (t) =>
          t.status === 'SURAT_TERBIT' &&
          !t.fileLaporanUrl &&
          !t.fileLaporanNama &&
          !t.tanggalLaporan,
      ),
    [sortedTasks],
  );

  const myDinasStats = useMemo(() => {
    if (!user) return { totalDinas: 0, dinasMingguIni: 0, dinasBulanIni: 0 };
    return getPegawaiDinasStats(user, tasks);
  }, [user, tasks]);

  const tasksOnSelectedDate = useMemo(
    () =>
      sortedTasks.filter((t) => {
        const s = parseLocalDate(t.tanggalMulai);
        const e = parseLocalDate(t.tanggalSelesai) || s;
        if (!s || !e) return false;
        return (
          isSameDay(selectedDate, s) ||
          isSameDay(selectedDate, e) ||
          (selectedDate >= s && selectedDate <= e)
        );
      }),
    [sortedTasks, selectedDate],
  );

  const priorityTask = belumLaporanTasks[0] ?? sortedTasks[0] ?? null;
  const openTaskModal = (task: AjuanSuratTugas) => {
    setSelectedAjuan(task);
    setIsModalOpen(true);
  };

  return (
    <div className="max-w-[1400px] mx-auto space-y-5">
      <DashboardDataStatusBar />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* KOLOM KIRI / UTAMA (8 Kolom) */}
        <div className="xl:col-span-8 space-y-5">
          {/* Bar Pencarian + Filter Cepat (mengikuti bar atas gambar) */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari perihal, nomor surat, atau lokasi..."
                className="w-full rounded-2xl bg-white pl-11 pr-4 py-2.5 text-xs sm:text-sm text-slate-700 placeholder:text-slate-400 shadow-[0_4px_16px_-6px_rgba(41,34,109,0.1)] focus:outline-none focus:ring-2 focus:ring-[#29226D]/25"
              />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'ALL' | 'SURAT_TERBIT' | 'PROSES')
                }
                aria-label="Filter status surat tugas"
                className="rounded-2xl bg-white px-4 py-2.5 text-xs font-semibold text-slate-600 shadow-[0_4px_16px_-6px_rgba(41,34,109,0.1)] focus:outline-none focus:ring-2 focus:ring-[#29226D]/25 cursor-pointer"
              >
                <option value="ALL">Semua Status</option>
                <option value="SURAT_TERBIT">Surat Terbit</option>
                <option value="PROSES">Dalam Proses</option>
              </select>
            </div>
          </div>

          {/* Kartu Grafik Statistik Penugasan (Kurva Amber) */}
          <div className="rounded-3xl bg-white p-5 sm:p-6 shadow-[0_6px_24px_-8px_rgba(41,34,109,0.08)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-800">
                  Statistik Penugasan Anda
                </h2>
                <p className="text-[11px] text-slate-400">
                  Distribusi surat tugas yang melibatkan {user?.nama || 'Anda'}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <div className="inline-flex items-center rounded-xl bg-[#F5F7FB] p-1">
                  <button
                    type="button"
                    onClick={() => setChartMode('mingguan')}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                      chartMode === 'mingguan'
                        ? 'bg-[#29226D] text-white shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    Mingguan
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMode('bulanan')}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                      chartMode === 'bulanan'
                        ? 'bg-[#29226D] text-white shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    Bulanan
                  </button>
                </div>
              </div>
            </div>

            <UserTaskCurveChart tasks={tasks} mode={chartMode} />
          </div>

          {/* 3 Kartu Metrik Ringkas (Kehadiran, Frekuensi Dinas, Ringkasan Progres Ring) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Kartu 1: Kehadiran (Hijau jika >= 80%, Amber jika >= 50%, Merah jika < 50%) */}
            {(() => {
              const isGood = persentaseKehadiranReal >= 80;
              const isWarn = persentaseKehadiranReal >= 50 && persentaseKehadiranReal < 80;
              const strokeColor = isGood ? '#10B981' : isWarn ? '#F59E0B' : '#F43F5E';
              const iconBg = isGood
                ? 'bg-emerald-50 text-emerald-600'
                : isWarn
                  ? 'bg-amber-50 text-amber-600'
                  : 'bg-rose-50 text-rose-500';
              const hoverText = isGood
                ? 'group-hover:text-emerald-600'
                : isWarn
                  ? 'group-hover:text-amber-600'
                  : 'group-hover:text-rose-500';

              return (
                <Link
                  to="/user/absensi/kehadiran"
                  className="group rounded-3xl bg-white p-5 shadow-[0_6px_24px_-8px_rgba(41,34,109,0.08)] hover:shadow-md transition flex flex-col justify-between gap-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className={`flex h-7 w-7 items-center justify-center rounded-xl ${iconBg}`}>
                        <Activity className="w-4 h-4" />
                      </span>
                      <span className="text-xs font-bold text-slate-700">Kehadiran</span>
                    </div>
                    <ChevronRight className={`w-4 h-4 text-slate-300 transition ${hoverText}`} />
                  </div>

                  <svg viewBox="0 0 140 42" className="w-full h-10">
                    <path
                      d="M4 24 L26 24 L36 12 L46 33 L56 8 L66 36 L76 20 L86 26 L98 24 L136 24"
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>

                  <div className="flex items-baseline justify-between">
                    <span className="text-2xl font-extrabold text-slate-900">
                      {persentaseKehadiranReal}%
                    </span>
                    <span className="text-[11px] font-medium text-slate-400">
                      Absensi tercatat
                    </span>
                  </div>
                </Link>
              );
            })()}

            {/* Kartu 2: Frekuensi Dinas (Aksen Biru Langit) */}
            <button
              type="button"
              onClick={() => setIsKalenderRekapOpen(true)}
              className="group text-left rounded-3xl bg-white p-5 shadow-[0_6px_24px_-8px_rgba(41,34,109,0.08)] hover:shadow-md transition flex flex-col justify-between gap-3 cursor-pointer"
            >
              <div className="flex items-center justify-between w-full">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-sky-50 text-sky-500">
                    <BarChart2 className="w-4 h-4" />
                  </span>
                  <span className="text-xs font-bold text-slate-700">Frekuensi Dinas</span>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-sky-500 transition" />
              </div>

              <div className="flex items-end justify-between gap-1.5 h-10 px-1">
                {[42, 65, 38, 88, 55, 95, 62, 48, 76, 54].map((h, idx) => (
                  <span
                    key={idx}
                    className="w-1.5 rounded-full bg-sky-400/80"
                    style={{ height: `${h}%` }}
                  />
                ))}
              </div>

              <div className="flex items-baseline justify-between w-full">
                <span className="text-2xl font-extrabold text-slate-900">
                  {myDinasStats.totalDinas}x
                </span>
                <span className="text-[11px] font-medium text-slate-400">
                  {myDinasStats.dinasBulanIni}x bulan ini
                </span>
              </div>
            </button>

            {/* Kartu 3: Ringkasan Status Tugas (Multi-Ring) */}
            <div className="rounded-3xl bg-white p-5 shadow-[0_6px_24px_-8px_rgba(41,34,109,0.08)] flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">Ringkasan Tugas</span>
                <Link
                  to="/user/arsip?tab=rekap-jp"
                  className="text-[11px] font-semibold text-[#29226D] hover:underline"
                >
                  Rekap JP
                </Link>
              </div>

              <UserMultiRingProgress
                total={taskProgress.total}
                items={[
                  { label: 'Terbit', count: taskProgress.terbit, color: '#10B981' },
                  { label: 'Dilaporkan', count: taskProgress.selesai, color: '#29226D' },
                  { label: 'Diproses', count: draftApprovalCount, color: '#F59E0B' },
                  {
                    label: 'Belum Lapor',
                    count: belumLaporanTasks.length,
                    color: '#F43F5E',
                  },
                ]}
              />
            </div>
          </div>

          {/* Tabel Ajuan / Surat Tugas Terbaru (Floating Highlight Baris Aktif) */}
          <div className="rounded-3xl bg-white p-5 sm:p-6 shadow-[0_6px_24px_-8px_rgba(41,34,109,0.08)] space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-800">
                  Surat Tugas Terbaru
                </h3>
                <p className="text-[11px] text-slate-400">
                  Klik baris untuk menyorot atau buka detail surat tugas
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  to="/user/arsip"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5F7FB] px-3 py-1.5 text-xs font-bold text-[#29226D] hover:bg-[#29226D] hover:text-white transition"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Lihat Semua</span>
                </Link>
              </div>
            </div>

            {/* Header Kolom */}
            <div className="hidden md:grid grid-cols-12 gap-3 px-4 text-[11px] font-semibold text-slate-400">
              <span className="col-span-5">Perihal &amp; Nomor</span>
              <span className="col-span-2">Unit</span>
              <span className="col-span-3">Jadwal</span>
              <span className="col-span-2 text-right">Status</span>
            </div>

            <div className="space-y-2.5">
              {filteredRecentTasks.map((item) => {
                const isSelected = item.id === effectiveActiveId;
                const isApproved = item.status === 'SURAT_TERBIT';
                const isRejected = item.status === 'DITOLAK';

                return (
                  <div
                    key={item.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setActiveRowId(item.id)}
                    onDoubleClick={() => openTaskModal(item)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        openTaskModal(item);
                      }
                    }}
                    className={`grid grid-cols-1 md:grid-cols-12 items-center gap-3 rounded-2xl px-4 py-3.5 transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#29226D] text-white shadow-[0_14px_30px_-10px_rgba(41,34,109,0.55)] md:scale-[1.01]'
                        : 'bg-[#F8FAFD] text-slate-700 hover:bg-slate-100/80'
                    }`}
                  >
                    <div className="md:col-span-5 flex items-center gap-3 min-w-0">
                      <PegawaiAvatar
                        nama={item.pegawaiDitugaskan?.[0]?.nama || item.pengaju.nama}
                        src={item.pegawaiDitugaskan?.[0]?.fotoAvatar}
                        className="w-8 h-8 shrink-0"
                        textClassName="text-[11px]"
                      />
                      <div className="min-w-0">
                        <p
                          className={`text-xs font-bold truncate ${
                            isSelected ? 'text-white' : 'text-slate-800'
                          }`}
                        >
                          {item.perihal}
                        </p>
                        <p
                          className={`text-[11px] font-mono truncate ${
                            isSelected ? 'text-indigo-200' : 'text-slate-400'
                          }`}
                        >
                          {item.nomorSurat}
                        </p>
                      </div>
                    </div>

                    <div className="md:col-span-2">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          isSelected
                            ? 'bg-white/15 text-white'
                            : 'bg-white text-[#29226D] border border-slate-200/70'
                        }`}
                      >
                        {item.unitKerja}
                      </span>
                    </div>

                    <div className="md:col-span-3 text-[11px]">
                      <p className={isSelected ? 'text-indigo-100 font-medium' : 'text-slate-600 font-medium'}>
                        {formatDate(item.tanggalMulai)}
                      </p>
                      <p className={`truncate ${isSelected ? 'text-indigo-200/80' : 'text-slate-400'}`}>
                        {formatLokasiDisplay(item.lokasiPenugasan)}
                      </p>
                    </div>

                    <div className="md:col-span-2 flex items-center justify-end gap-2">
                      <span
                        title={item.status}
                        className={`flex h-7 w-7 items-center justify-center rounded-full ${
                          isApproved
                            ? isSelected
                              ? 'bg-emerald-400/20 text-emerald-300'
                              : 'bg-emerald-50 text-emerald-600'
                            : isRejected
                              ? 'bg-rose-500/20 text-rose-400'
                              : 'bg-amber-400/20 text-amber-500'
                        }`}
                      >
                        {isApproved ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : isRejected ? (
                          <X className="w-3.5 h-3.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                      </span>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openTaskModal(item);
                        }}
                        aria-label={`Detail ${item.nomorSurat}`}
                        className={`flex h-7 w-7 items-center justify-center rounded-lg transition cursor-pointer ${
                          isSelected
                            ? 'text-indigo-200 hover:bg-white/15 hover:text-white'
                            : 'text-slate-400 hover:bg-white hover:text-slate-800'
                        }`}
                      >
                        <MoreHorizontal className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}

              {filteredRecentTasks.length === 0 && (
                <div className="rounded-2xl bg-[#F8FAFD] py-10 text-center text-xs text-slate-400">
                  Belum ada surat tugas yang sesuai filter.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* PANEL KANAN (4 Kolom — Ringkasan Cepat, Kalender & Prioritas) */}
        <div className="xl:col-span-4 rounded-3xl bg-white p-5 shadow-[0_6px_24px_-8px_rgba(41,34,109,0.08)] space-y-6">
          {/* 4 Kartu Mini Status Interaktif (Bisa diklik ke tab Arsip terkait) */}
          <div className="grid grid-cols-4 gap-2">
            <Link
              to="/user/arsip"
              title="Lihat daftar surat tugas terbit"
              className="group rounded-2xl bg-emerald-50/80 p-2 text-center flex flex-col justify-between gap-1.5 border border-emerald-100 hover:border-emerald-300 hover:-translate-y-0.5 hover:shadow-sm transition cursor-pointer"
            >
              <span className="text-[10px] font-semibold text-emerald-700 flex items-center justify-center gap-0.5">
                <span>Terbit</span>
                <ArrowUpRight className="w-2.5 h-2.5 opacity-60 group-hover:opacity-100 transition" />
              </span>
              <span className="rounded-xl bg-emerald-500 py-1 text-xs font-extrabold text-white shadow-xs">
                {taskProgress.terbit}
              </span>
            </Link>

            <Link
              to="/user/arsip?tab=laporan"
              title="Lihat laporan hasil yang sudah diunggah"
              className="group rounded-2xl bg-[#F5F7FB] p-2 text-center flex flex-col justify-between gap-1 border border-transparent hover:border-[#29226D]/25 hover:-translate-y-0.5 hover:shadow-sm transition cursor-pointer"
            >
              <span className="text-[10px] font-semibold text-slate-500 flex items-center justify-center gap-0.5">
                <span>Laporan</span>
                <ArrowUpRight className="w-2.5 h-2.5 text-[#29226D]/60 group-hover:text-[#29226D] transition" />
              </span>
              <span className="text-sm font-extrabold text-[#29226D]">
                {taskProgress.selesai}/{taskProgress.total}
              </span>
            </Link>

            <Link
              to="/user/arsip?tab=rekap-jp"
              title="Lihat rekap beban kerja (JP)"
              className="group rounded-2xl bg-[#F5F7FB] p-2 text-center flex flex-col justify-between gap-1 border border-transparent hover:border-[#29226D]/25 hover:-translate-y-0.5 hover:shadow-sm transition cursor-pointer"
            >
              <span className="text-[10px] font-semibold text-slate-500 flex items-center justify-center gap-0.5">
                <span>Proses</span>
                <ArrowUpRight className="w-2.5 h-2.5 text-slate-400 group-hover:text-[#29226D] transition" />
              </span>
              <span className={`text-sm font-extrabold ${draftApprovalCount > 0 ? 'text-amber-600' : 'text-slate-700'}`}>
                {draftApprovalCount}
              </span>
            </Link>

            <Link
              to="/user/arsip?tab=belum-laporan"
              title="Lihat surat tugas yang belum dilaporkan"
              className={`group rounded-2xl p-2 text-center flex flex-col justify-between gap-1.5 hover:-translate-y-0.5 hover:shadow-sm transition cursor-pointer ${
                belumLaporanTasks.length > 0
                  ? 'bg-[#FFF5F5] border border-rose-100 hover:border-rose-300'
                  : 'bg-[#F5F7FB] border border-transparent hover:border-slate-300'
              }`}
            >
              <span className={`text-[10px] font-semibold flex items-center justify-center gap-0.5 ${belumLaporanTasks.length > 0 ? 'text-rose-500' : 'text-slate-500'}`}>
                <span>Belum</span>
                <ArrowUpRight className="w-2.5 h-2.5 opacity-60 group-hover:opacity-100 transition" />
              </span>
              <span
                className={
                  belumLaporanTasks.length > 0
                    ? 'rounded-xl bg-[#F43F5E] py-1 text-xs font-extrabold text-white shadow-xs'
                    : 'text-sm font-extrabold text-slate-700'
                }
              >
                {belumLaporanTasks.length}
              </span>
            </Link>
          </div>

          {/* Kalender Mingguan Interaktif */}
          <div className="space-y-2">
            <UserWeeklyCalendarStrip
              weekOffset={weekOffset}
              onChangeWeek={(delta) => setWeekOffset((prev) => prev + delta)}
              selectedDate={selectedDate}
              onSelectDate={setSelectedDate}
              tasks={tasks}
              onOpenFullCalendar={() => setIsKalenderRekapOpen(true)}
            />
            <p className="text-[11px] text-slate-400 px-1">
              {tasksOnSelectedDate.length > 0
                ? `${tasksOnSelectedDate.length} penugasan aktif pada ${formatDate(
                    `${selectedDate.getFullYear()}-${String(selectedDate.getMonth() + 1).padStart(2, '0')}-${String(selectedDate.getDate()).padStart(2, '0')}`,
                  )}`
                : 'Tidak ada jadwal dinas pada tanggal dipilih'}
            </p>
          </div>

          {/* Kartu Agenda Prioritas (Merah untuk Laporan Menunggu sesuai semantik Belum Lapor) */}
          {belumLaporanTasks.length > 0 ? (
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#F43F5E] p-4 text-white shadow-[0_14px_30px_-10px_rgba(244,63,94,0.45)]">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/20 text-white shrink-0">
                  <UploadCloud className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate">
                    {belumLaporanTasks.length} Laporan Menunggu
                  </p>
                  <p className="text-[11px] text-rose-100 truncate">
                    {belumLaporanTasks[0].perihal}
                  </p>
                </div>
              </div>
              <Link
                to={`/user/upload-surat?id=${encodeURIComponent(belumLaporanTasks[0].id)}`}
                aria-label="Upload laporan prioritas"
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-[#F43F5E] hover:bg-rose-50 transition shrink-0"
              >
                <ChevronRight className="w-4 h-4" />
              </Link>
            </div>
          ) : priorityTask ? (
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#10B981] p-4 text-white shadow-[0_14px_30px_-10px_rgba(16,185,129,0.4)]">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/20 text-white shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate">{priorityTask.nomorSurat}</p>
                  <p className="text-[11px] text-emerald-50 truncate">
                    {priorityTask.perihal}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => openTaskModal(priorityTask)}
                aria-label="Lihat detail surat prioritas"
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-emerald-700 hover:bg-emerald-50 transition shrink-0 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          ) : null}

          {/* Kartu Ringkas Izin & Cuti (Gaya bersih senada Ringkasan Tugas, bentuk bar progres) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-slate-700">Izin &amp; Cuti</p>
              <Link
                to="/user/absensi/cuti"
                className="text-[11px] font-semibold text-[#29226D] hover:underline"
              >
                Ajukan
              </Link>
            </div>
            <Link
              to="/user/absensi/cuti"
              className="block rounded-2xl bg-[#F8FAFD] p-4 hover:bg-slate-100/80 transition space-y-3"
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xl font-extrabold text-slate-900">
                  {Math.max(12 - myCutiSummary.disetujui, 0)} Hari
                </span>
                <span className="text-[11px] font-medium text-slate-400">
                  Sisa hak cuti
                </span>
              </div>

              {/* Progress Bar Segmen */}
              <div className="h-2.5 w-full rounded-full bg-slate-200/80 overflow-hidden flex">
                {myCutiSummary.disetujui > 0 && (
                  <div
                    className="h-full bg-[#10B981]"
                    style={{ width: `${Math.min((myCutiSummary.disetujui / 12) * 100, 100)}%` }}
                  />
                )}
                {myCutiSummary.menunggu > 0 && (
                  <div
                    className="h-full bg-[#F59E0B]"
                    style={{ width: `${Math.min((myCutiSummary.menunggu / 12) * 100, 100)}%` }}
                  />
                )}
                <div className="h-full flex-1 bg-[#29226D]/15" />
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-[#10B981]" />
                  Disetujui <strong className="text-slate-800">{myCutiSummary.disetujui}</strong>
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
                  Menunggu <strong className="text-slate-800">{myCutiSummary.menunggu}</strong>
                </span>
              </div>
            </Link>
          </div>
        </div>
      </div>

      <DashboardAjuanDetailModal
        ajuan={selectedAjuan}
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        formatLokasiDisplay={formatLokasiDisplay}
      />

      <KalenderRekapDinasModal
        isOpen={isKalenderRekapOpen}
        onClose={() => setIsKalenderRekapOpen(false)}
        pegawai={user}
        tasks={tasks}
      />
    </div>
  );
};
