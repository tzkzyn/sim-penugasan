import { useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { isSameDay } from 'date-fns';
import {
  Activity,
  ArrowUpRight,
  Check,
  ChevronRight,
  Clock,
  FileText,
  MapPin,
  MoreHorizontal,
  Search,
  SlidersHorizontal,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { usePengajuanCuti } from '@/hooks/usePengajuanCuti';
import { usePresensiStorage } from '@/hooks/usePresensiStorage';
import { usePenugasan } from '@/context/PenugasanContext';
import { usePemetaanFilter } from '@/hooks/usePemetaanFilter';
import { PenugasanMap } from '@/components/map/PenugasanMap';
import { DashboardAjuanDetailModal } from '@/components/ui/DashboardAjuanDetailModal';
import { DashboardDataStatusBar } from '@/components/ui/DashboardDataStatusBar';
import { PegawaiAvatar } from '@/components/ui/PegawaiAvatar';
import { TaskNewTodayBadge } from '@/components/ui/TaskLaunchTimestampInfo';
import {
  UserMultiRingProgress,
  UserTaskCurveChart,
  UserWeeklyCalendarStrip,
} from '@/components/user/UserDashboardWidgets';
import { UNIT_COLORS } from '@/data/dummyData';
import type { AjuanSuratTugas } from '@/types';
import {
  formatDate,
  formatLokasiDisplay,
  getAdminBasePath,
  parseLocalDate,
} from '@/utils/formatter';
import { hasLaporan, sortTasksNewestFirst } from '@/utils/penugasanHelpers';

export const DashboardPage = () => {
  const { user } = useAuth();
  const basePrefix = getAdminBasePath(user?.role);

  const [chartMode, setChartMode] = useState<'mingguan' | 'bulanan'>('bulanan');
  const [taskSearch, setTaskSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'SURAT_TERBIT' | 'PROSES'>('ALL');
  const [activeRowId, setActiveRowId] = useState<string | null>(null);
  const navigate = useNavigate();
  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [selectedAjuan, setSelectedAjuan] = useState<AjuanSuratTugas | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const { mapLocations } = usePemetaanFilter();

  const { tasks: rawTasks, pegawaiList } = usePenugasan();
  const tasks = useMemo(() => rawTasks.filter((t) => t.status !== 'DRAFT'), [rawTasks]);
  const { riwayatPresensi } = usePresensiStorage(user);
  const { cutiList } = usePengajuanCuti();

  const sortedTasks = useMemo(() => sortTasksNewestFirst(tasks), [tasks]);

  const filteredRecentTasks = useMemo(() => {
    const q = taskSearch.trim().toLowerCase();
    return sortedTasks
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
  }, [sortedTasks, taskSearch, statusFilter]);

  const effectiveActiveId =
    activeRowId && filteredRecentTasks.some((t) => t.id === activeRowId)
      ? activeRowId
      : (filteredRecentTasks[0]?.id ?? null);

  const summaryStats = useMemo(() => {
    const total = tasks.length;
    const terbit = tasks.filter((t) => t.status === 'SURAT_TERBIT').length;
    const dilaporkan = tasks.filter(hasLaporan).length;
    const proses = tasks.filter(
      (t) =>
        t.status === 'VERIFIKASI_SUBBAGIAN' ||
        t.status === 'PERSETUJUAN_PIMPINAN',
    ).length;
    const belumLaporan = tasks.filter((t) => t.status === 'SURAT_TERBIT' && !hasLaporan(t)).length;
    return { total, terbit, dilaporkan, proses, belumLaporan };
  }, [tasks]);

  const recentPresensi = useMemo(() => {
    const today = new Date();
    const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    return riwayatPresensi.filter((p) => p.tanggal === todayIso).slice(0, 4);
  }, [riwayatPresensi]);

  const tasksOnSelectedDate = useMemo(
    () =>
      sortedTasks.filter((t) => {
        const s = parseLocalDate(t.tanggalMulai);
        const e = parseLocalDate(t.tanggalSelesai || t.tanggalMulai);
        if (!s || !e) return false;
        return (
          isSameDay(selectedDate, s) ||
          isSameDay(selectedDate, e) ||
          (selectedDate >= s && selectedDate <= e)
        );
      }),
    [sortedTasks, selectedDate],
  );

  const cutiGlobalStats = useMemo(() => {
    const menunggu = cutiList.filter((c) => c.status === 'MENUNGGU').length;
    const disetujui = cutiList.filter((c) => c.status === 'DISETUJUI').length;
    return { total: cutiList.length, menunggu, disetujui };
  }, [cutiList]);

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
          {/* Bar Pencarian + Filter Cepat */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={taskSearch}
                onChange={(e) => setTaskSearch(e.target.value)}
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

              <Link
                to={`${basePrefix}/pemetaan`}
                className="inline-flex items-center gap-1.5 rounded-2xl bg-white px-4 py-2.5 text-xs font-semibold text-[#29226D] shadow-[0_4px_16px_-6px_rgba(41,34,109,0.1)] hover:bg-[#29226D] hover:text-white transition"
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>Peta</span>
              </Link>
            </div>
          </div>

          {/* Kartu Grafik Statistik Penugasan (Kurva Amber) */}
          <div className="rounded-3xl bg-white p-5 sm:p-6 shadow-[0_6px_24px_-8px_rgba(41,34,109,0.08)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-800">
                  Statistik Penugasan Instansi
                </h2>
                <p className="text-[11px] text-slate-400">
                  Distribusi seluruh surat tugas ({user?.unitKerja || 'BBPPMPV BMTI'})
                </p>
              </div>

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

            <UserTaskCurveChart tasks={tasks} mode={chartMode} />
          </div>

          {/* 3 Kartu Metrik Ringkas (Pegawai, Presensi Hari Ini, Ringkasan Tugas) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Link
              to={`${basePrefix}/anggota`}
              className="group rounded-3xl bg-white p-5 shadow-[0_6px_24px_-8px_rgba(41,34,109,0.08)] hover:shadow-md transition flex flex-col justify-between gap-3"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#29226D]/10 text-[#29226D]">
                    <Users className="w-4 h-4" />
                  </span>
                  <span className="text-xs font-bold text-slate-700">Total Pegawai</span>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-[#29226D] transition" />
              </div>

              <div className="flex items-end gap-1.5 h-10 pt-1">
                {[38, 62, 50, 82, 68, 92, 74, 88].map((h, i) => (
                  <span
                    key={i}
                    className="flex-1 rounded-full bg-[#29226D]/20 group-hover:bg-[#29226D]/35 transition"
                    style={{ height: `${h}%` }}
                  />
                ))}
              </div>

              <div className="flex items-baseline justify-between">
                <span className="text-2xl font-extrabold text-slate-900">
                  {pegawaiList.length}
                </span>
                <span className="text-[11px] font-medium text-slate-400">
                  Pegawai terdaftar
                </span>
              </div>
            </Link>

            <Link
              to={`${basePrefix}/absensi`}
              className="group rounded-3xl bg-white p-5 shadow-[0_6px_24px_-8px_rgba(41,34,109,0.08)] hover:shadow-md transition flex flex-col justify-between gap-3"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                    <Activity className="w-4 h-4" />
                  </span>
                  <span className="text-xs font-bold text-slate-700">Presensi Hari Ini</span>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-emerald-600 transition" />
              </div>

              <svg viewBox="0 0 140 42" className="w-full h-10">
                <path
                  d="M4 24 L26 24 L36 12 L46 33 L56 8 L66 36 L76 20 L86 26 L98 24 L136 24"
                  fill="none"
                  stroke="#10B981"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>

              <div className="flex items-baseline justify-between">
                <span className="text-2xl font-extrabold text-slate-900">
                  {recentPresensi.length}
                </span>
                <span className="text-[11px] font-medium text-slate-400">
                  Aktivitas hari ini
                </span>
              </div>
            </Link>

            <div className="rounded-3xl bg-white p-5 shadow-[0_6px_24px_-8px_rgba(41,34,109,0.08)] flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">Ringkasan Tugas</span>
                <Link
                  to={`${basePrefix}/rekap-penugasan`}
                  className="text-[11px] font-semibold text-[#29226D] hover:underline"
                >
                  Rekap
                </Link>
              </div>

              <UserMultiRingProgress
                total={summaryStats.total}
                items={[
                  { label: 'Terbit', count: summaryStats.terbit, color: '#10B981' },
                  { label: 'Dilaporkan', count: summaryStats.dilaporkan, color: '#29226D' },
                  { label: 'Diproses', count: summaryStats.proses, color: '#F59E0B' },
                  { label: 'Belum Lapor', count: summaryStats.belumLaporan, color: '#F43F5E' },
                ]}
              />
            </div>
          </div>

          {/* Daftar Ajuan Surat Tugas Terbaru (Floating Highlight Baris Aktif) */}
          <div className="rounded-3xl bg-white p-5 sm:p-6 shadow-[0_6px_24px_-8px_rgba(41,34,109,0.08)] space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-800">
                  Ajuan Surat Tugas Terbaru
                </h3>
                <p className="text-[11px] text-slate-400">
                  Klik baris untuk menyorot atau buka detail ajuan surat tugas
                </p>
              </div>
              <Link
                to={`${basePrefix}/arsip`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5F7FB] px-3 py-1.5 text-xs font-bold text-[#29226D] hover:bg-[#29226D] hover:text-white transition"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Lihat Arsip</span>
              </Link>
            </div>

            <div className="hidden md:grid grid-cols-12 gap-3 px-4 text-[11px] font-semibold text-slate-400">
              <span className="col-span-5">Perihal &amp; Nomor</span>
              <span className="col-span-3">Lokasi</span>
              <span className="col-span-2">Tanggal</span>
              <span className="col-span-2 text-right">Status</span>
            </div>

            <div className="space-y-2.5">
              {filteredRecentTasks.map((item) => {
                const isSelected = item.id === effectiveActiveId;
                const isApproved = item.status === 'SURAT_TERBIT';
                const isRejected = item.status === 'DITOLAK';
                const unitColor = UNIT_COLORS[item.unitKerja] || {
                  bg: 'bg-slate-100',
                  text: 'text-slate-700',
                };

                return (
                  <div
                    key={item.id}
                    onClick={() => {
                      setActiveRowId(item.id);
                      openTaskModal(item);
                    }}
                    className={`grid grid-cols-1 md:grid-cols-12 items-start md:items-center gap-3 rounded-2xl px-4 py-3.5 transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#29226D] text-white shadow-[0_14px_30px_-10px_rgba(41,34,109,0.55)]'
                        : 'bg-[#F8FAFD] text-slate-700 hover:bg-slate-100/80'
                    }`}
                  >
                    <div className="md:col-span-5 flex items-center gap-3 min-w-0">
                      <PegawaiAvatar
                        nama={item.pegawaiDitugaskan[0]?.nama || item.pengaju.nama}
                        src={item.pegawaiDitugaskan[0]?.fotoAvatar}
                        className="w-9 h-9 shrink-0"
                        textClassName="text-xs"
                      />
                      <div className="min-w-0">
                        <p
                          className={`text-xs sm:text-sm font-bold truncate ${
                            isSelected ? 'text-white' : 'text-slate-900'
                          }`}
                        >
                          {item.perihal}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className={isSelected ? 'text-indigo-200 font-mono' : 'text-slate-400 font-mono'}>
                            {item.nomorSurat}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold ${
                              isSelected ? 'bg-white/15 text-white' : `${unitColor.bg} ${unitColor.text}`
                            }`}
                          >
                            {item.unitKerja}
                          </span>
                          <TaskNewTodayBadge task={item} inverted={isSelected} />
                        </div>
                      </div>
                    </div>

                    <div className="md:col-span-3 text-xs truncate">
                      <span className={isSelected ? 'text-indigo-100' : 'text-slate-500'}>
                        {formatLokasiDisplay(item.lokasiPenugasan)}
                      </span>
                    </div>

                    <div className="md:col-span-2 text-xs font-medium whitespace-nowrap">
                      <span className={isSelected ? 'text-indigo-100' : 'text-slate-600'}>
                        {formatDate(item.tanggalMulai)}
                      </span>
                    </div>

                    <div className="md:col-span-2 flex items-center justify-end gap-2">
                      <span
                        title={isApproved ? 'Surat Terbit' : isRejected ? 'Ditolak' : 'Dalam Proses'}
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
                  Belum ada ajuan surat tugas yang sesuai filter.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* PANEL KANAN (4 Kolom — Status Interaktif, Kalender, Prioritas, Presensi, Cuti & Peta) */}
        <div className="xl:col-span-4 space-y-6">
          <div className="rounded-3xl bg-white p-5 shadow-[0_6px_24px_-8px_rgba(41,34,109,0.08)] space-y-6">
          {/* 4 Kartu Mini Status Interaktif */}
          <div className="grid grid-cols-4 gap-2">
            <Link
              to={`${basePrefix}/arsip`}
              title="Lihat surat terbit di Arsip"
              className="group rounded-2xl bg-emerald-50/80 p-2 text-center flex flex-col justify-between gap-1.5 border border-emerald-100 hover:border-emerald-300 hover:-translate-y-0.5 hover:shadow-sm transition cursor-pointer"
            >
              <span className="text-[10px] font-semibold text-emerald-700 flex items-center justify-center gap-0.5">
                <span>Terbit</span>
                <ArrowUpRight className="w-2.5 h-2.5 opacity-60 group-hover:opacity-100 transition" />
              </span>
              <span className="rounded-xl bg-emerald-500 py-1 text-xs font-extrabold text-white shadow-xs">
                {summaryStats.terbit}
              </span>
            </Link>

            <Link
              to={`${basePrefix}/rekap-penugasan`}
              title="Lihat total penugasan di Rekap"
              className="group rounded-2xl bg-[#F5F7FB] p-2 text-center flex flex-col justify-between gap-1 border border-transparent hover:border-[#29226D]/25 hover:-translate-y-0.5 hover:shadow-sm transition cursor-pointer"
            >
              <span className="text-[10px] font-semibold text-slate-500 flex items-center justify-center gap-0.5">
                <span>Total</span>
                <ArrowUpRight className="w-2.5 h-2.5 text-[#29226D]/60 group-hover:text-[#29226D] transition" />
              </span>
              <span className="text-sm font-extrabold text-[#29226D]">
                {summaryStats.total}
              </span>
            </Link>

            <Link
              to={`${basePrefix}/arsip`}
              title="Lihat ajuan dalam proses di Arsip"
              className="group rounded-2xl bg-[#F5F7FB] p-2 text-center flex flex-col justify-between gap-1 border border-transparent hover:border-amber-300 hover:-translate-y-0.5 hover:shadow-sm transition cursor-pointer"
            >
              <span className="text-[10px] font-semibold text-slate-500 flex items-center justify-center gap-0.5">
                <span>Proses</span>
                <ArrowUpRight className="w-2.5 h-2.5 text-slate-400 group-hover:text-amber-600 transition" />
              </span>
              <span className={`text-sm font-extrabold ${summaryStats.proses > 0 ? 'text-amber-600' : 'text-slate-700'}`}>
                {summaryStats.proses}
              </span>
            </Link>

            <Link
              to={`${basePrefix}/arsip?tab=belum-laporan`}
              title="Lihat penugasan yang belum dilaporkan"
              className={`group rounded-2xl p-2 text-center flex flex-col justify-between gap-1.5 hover:-translate-y-0.5 hover:shadow-sm transition cursor-pointer ${
                summaryStats.belumLaporan > 0
                  ? 'bg-[#FFF5F5] border border-rose-100 hover:border-rose-300'
                  : 'bg-[#F5F7FB] border border-transparent hover:border-slate-300'
              }`}
            >
              <span className={`text-[10px] font-semibold flex items-center justify-center gap-0.5 ${summaryStats.belumLaporan > 0 ? 'text-rose-500' : 'text-slate-500'}`}>
                <span>Belum</span>
                <ArrowUpRight className="w-2.5 h-2.5 opacity-60 group-hover:opacity-100 transition" />
              </span>
              <span
                className={
                  summaryStats.belumLaporan > 0
                    ? 'rounded-xl bg-[#F43F5E] py-1 text-xs font-extrabold text-white shadow-xs'
                    : 'text-sm font-extrabold text-slate-700'
                }
              >
                {summaryStats.belumLaporan}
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
              onOpenFullCalendar={() => navigate(`${basePrefix}/pemetaan`)}
            />
            <p className="text-[11px] text-slate-400 px-1">
              {tasksOnSelectedDate.length > 0
                ? `${tasksOnSelectedDate.length} penugasan aktif pada ${formatDate(
                    `${selectedDate.getFullYear()}-${String(selectedDate.getMonth() + 1).padStart(2, '0')}-${String(selectedDate.getDate()).padStart(2, '0')}`,
                  )}`
                : 'Tidak ada jadwal dinas pada tanggal dipilih'}
            </p>
          </div>

          {/* Kartu Agenda Prioritas */}
          {summaryStats.belumLaporan > 0 ? (
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#F43F5E] p-4 text-white shadow-[0_14px_30px_-10px_rgba(244,63,94,0.45)]">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/20 text-white shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate">
                    {summaryStats.belumLaporan} Belum Dilaporkan
                  </p>
                  <p className="text-[11px] text-rose-100 truncate">
                    Surat terbit menunggu laporan pegawai
                  </p>
                </div>
              </div>
              <Link
                to={`${basePrefix}/arsip?tab=belum-laporan`}
                aria-label="Lihat laporan belum diunggah"
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-[#F43F5E] hover:bg-rose-50 transition shrink-0"
              >
                <ChevronRight className="w-4 h-4" />
              </Link>
            </div>
          ) : summaryStats.proses > 0 ? (
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#F59E0B] p-4 text-white shadow-[0_14px_30px_-10px_rgba(245,158,11,0.45)]">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/20 text-white shrink-0">
                  <Clock className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate">
                    {summaryStats.proses} Ajuan Diproses
                  </p>
                  <p className="text-[11px] text-amber-50 truncate">
                    Menunggu verifikasi &amp; persetujuan
                  </p>
                </div>
              </div>
              <Link
                to={`${basePrefix}/arsip`}
                aria-label="Lihat ajuan dalam proses di Arsip"
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-amber-600 hover:bg-amber-50 transition shrink-0"
              >
                <ChevronRight className="w-4 h-4" />
              </Link>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#10B981] p-4 text-white shadow-[0_14px_30px_-10px_rgba(16,185,129,0.4)]">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/20 text-white shrink-0">
                  <Check className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate">Semua Penugasan Lengkap</p>
                  <p className="text-[11px] text-emerald-50 truncate">
                    Tidak ada laporan atau ajuan tertunda
                  </p>
                </div>
              </div>
            </div>
          )}

          </div>

          {/* Presensi Pegawai Hari Ini */}
          <div className="rounded-3xl bg-white p-5 shadow-[0_6px_24px_-8px_rgba(41,34,109,0.08)] space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-slate-700">Presensi Hari Ini</p>
              <Link
                to={`${basePrefix}/absensi`}
                className="text-[11px] font-semibold text-[#29226D] hover:underline"
              >
                Lihat Semua
              </Link>
            </div>
            {recentPresensi.length > 0 ? (
              <div className="space-y-2">
                {recentPresensi.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2.5 rounded-2xl bg-[#F8FAFD] px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <PegawaiAvatar nama={p.nama} className="w-8 h-8 shrink-0" textClassName="text-[10px]" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-800 truncate">{p.nama}</p>
                        <p className="text-[10px] text-slate-400">{p.unitKerja}</p>
                      </div>
                    </div>
                    <span className="font-mono text-[11px] font-bold text-emerald-600 shrink-0">
                      {p.jamMasuk}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl bg-[#F8FAFD] px-4 py-4 text-center text-xs text-slate-400">
                Belum ada presensi tercatat hari ini.
              </div>
            )}
          </div>

          {/* Ringkasan Izin & Cuti Pegawai */}
          <div className="rounded-3xl bg-white p-5 shadow-[0_6px_24px_-8px_rgba(41,34,109,0.08)] space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-slate-700">Izin &amp; Cuti Pegawai</p>
              <Link
                to={`${basePrefix}/absensi?tab=pegawai-lain`}
                className="text-[11px] font-semibold text-[#29226D] hover:underline"
              >
                Detail
              </Link>
            </div>
            <Link
              to={`${basePrefix}/absensi?tab=pegawai-lain`}
              className="block rounded-2xl bg-[#F8FAFD] p-4 hover:bg-slate-100/80 transition space-y-3"
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xl font-extrabold text-slate-900">
                  {cutiGlobalStats.total} Pengajuan
                </span>
                <span className="text-[11px] font-medium text-slate-400">
                  Rekap cuti instansi
                </span>
              </div>

              <div className="h-2.5 w-full rounded-full bg-slate-200/80 overflow-hidden flex">
                {cutiGlobalStats.disetujui > 0 && (
                  <div
                    className="h-full bg-[#10B981]"
                    style={{
                      width: `${Math.min((cutiGlobalStats.disetujui / Math.max(cutiGlobalStats.total, 1)) * 100, 100)}%`,
                    }}
                  />
                )}
                {cutiGlobalStats.menunggu > 0 && (
                  <div
                    className="h-full bg-[#F59E0B]"
                    style={{
                      width: `${Math.min((cutiGlobalStats.menunggu / Math.max(cutiGlobalStats.total, 1)) * 100, 100)}%`,
                    }}
                  />
                )}
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-[#10B981]" />
                  Disetujui <strong className="text-slate-800">{cutiGlobalStats.disetujui}</strong>
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
                  Menunggu <strong className="text-slate-800">{cutiGlobalStats.menunggu}</strong>
                </span>
              </div>
            </Link>
          </div>

          {/* Peta Sebaran Penugasan */}
          <div className="rounded-3xl bg-white p-5 shadow-[0_6px_24px_-8px_rgba(41,34,109,0.08)] space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-slate-700">Peta Sebaran Tugas</p>
              <Link
                to={`${basePrefix}/pemetaan`}
                className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#29226D] hover:underline"
              >
                Buka Peta <ArrowUpRight className="h-3 w-3" />
              </Link>
            </div>
            <div className="overflow-hidden rounded-2xl bg-[#F8FAFD] shadow-[0_4px_16px_-8px_rgba(41,34,109,0.08)]">
              <PenugasanMap locations={mapLocations} height="h-[250px]" defaultZoom={5} />
              <div className="flex items-center justify-between px-3.5 py-2.5 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-600">
                  <MapPin className="h-3.5 w-3.5 text-[#29226D]" />
                  {mapLocations.length} titik lokasi penugasan
                </span>
                <Link
                  to={`${basePrefix}/pemetaan`}
                  className="font-semibold text-[#29226D] hover:underline"
                >
                  Detail
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>

      <DashboardAjuanDetailModal
        ajuan={selectedAjuan}
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        formatLokasiDisplay={formatLokasiDisplay}
      />
    </div>
  );
};
