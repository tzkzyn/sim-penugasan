import { useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { isSameDay } from 'date-fns';
import {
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
} from '@/components/ui/DashboardWidgets';
import { UNIT_COLORS } from '@/utils/unitColors';
import type { AjuanSuratTugas } from '@/types';
import {
  formatDate,
  formatLokasiDisplay,
  getAdminBasePath,
  parseLocalDate,
} from '@/utils/formatter';
import { sortTasksNewestFirst } from '@/utils/penugasanHelpers';

export const DashboardPage = () => {
  const { user } = useAuth();
  const basePrefix = getAdminBasePath(user?.role);

  const [chartMode, setChartMode] = useState<'mingguan' | 'bulanan'>('bulanan');
  const [taskSearch, setTaskSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'SURAT_TERBIT' | 'PROSES' | 'DITOLAK'>('SURAT_TERBIT');
  const [activeRowId, setActiveRowId] = useState<string | null>(null);
  const navigate = useNavigate();
  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [selectedAjuan, setSelectedAjuan] = useState<AjuanSuratTugas | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const { mapLocations } = usePemetaanFilter();

  const { tasks: rawTasks, pegawaiList } = usePenugasan();
  const tasks = useMemo(() => rawTasks.filter((t) => t.status !== 'DRAFT'), [rawTasks]);

  const sortedTasks = useMemo(() => sortTasksNewestFirst(tasks), [tasks]);

  const filteredRecentTasks = useMemo(() => {
    const q = taskSearch.trim().toLowerCase();
    return sortedTasks
      .filter((item) => {
        if (item.status !== 'SURAT_TERBIT') return false;
        if (!q) return true;
        return (
          item.perihal.toLowerCase().includes(q) ||
          item.nomorSurat.toLowerCase().includes(q) ||
          item.lokasiPenugasan.toLowerCase().includes(q)
        );
      })
      .slice(0, 12);
  }, [sortedTasks, taskSearch]);

  const effectiveActiveId =
    activeRowId && filteredRecentTasks.some((t) => t.id === activeRowId)
      ? activeRowId
      : (filteredRecentTasks[0]?.id ?? null);

  const summaryStats = useMemo(() => {
    const manualInputTotal = tasks.filter(
      (t) => Boolean(t.isExternalSinde) || (t.nomorSurat || '').startsWith('MON-ST/'),
    ).length;
    return { manualInputTotal };
  }, [tasks]);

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

  const openTaskModal = (task: AjuanSuratTugas) => {
    setSelectedAjuan(task);
    setIsModalOpen(true);
  };

  return (
    <div className="max-w-[1400px] mx-auto space-y-5">
      <DashboardDataStatusBar />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* KOLOM KIRI / UTAMA (8 Kolom) */}
        <div className="xl:col-span-8 flex flex-col gap-5">
          {/* Bar Pencarian + Filter Cepat */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={taskSearch}
                onChange={(e) => setTaskSearch(e.target.value)}
                placeholder="Cari perihal, nomor surat, atau lokasi..."
                className="w-full rounded-2xl bg-white pl-11 pr-4 py-2.5 text-xs sm:text-sm text-slate-700 placeholder:text-slate-400 shadow-[0_4px_16px_-6px_rgba(90,129,250,0.1)] focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/25"
              />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'ALL' | 'SURAT_TERBIT' | 'PROSES' | 'DITOLAK')
                }
                aria-label="Filter status surat tugas"
                className="rounded-2xl bg-white px-4 py-2.5 text-xs font-semibold text-slate-600 shadow-[0_4px_16px_-6px_rgba(90,129,250,0.1)] focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/25 cursor-pointer"
              >
                <option value="ALL">Semua Status</option>
                <option value="SURAT_TERBIT">Surat Terbit</option>
                <option value="PROSES">Dalam Proses</option>
                <option value="DITOLAK">Ditolak</option>
              </select>

              <Link
                to={`${basePrefix}/pemetaan`}
                className="inline-flex items-center gap-1.5 rounded-2xl bg-white px-4 py-2.5 text-xs font-semibold text-[#5A81FA] shadow-[0_4px_16px_-6px_rgba(90,129,250,0.1)] hover:bg-[#5A81FA] hover:text-white transition"
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>Peta</span>
              </Link>
            </div>
          </div>

          {/* Kartu Grafik Statistik Penugasan (Kurva Amber) */}
          <div className="rounded-3xl bg-white p-5 sm:p-6 shadow-[0_6px_24px_-8px_rgba(90,129,250,0.08)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-800">
                  Statistik Penugasan Instansi
                </h2>
                <p className="text-[11px] text-slate-400">
                  Distribusi surat tugas terbit ({user?.unitKerja || 'BBPPMPV BMTI'})
                </p>
              </div>

              <div className="inline-flex items-center rounded-xl bg-[#F5F7FB] p-1">
                <button
                  type="button"
                  onClick={() => setChartMode('mingguan')}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                    chartMode === 'mingguan'
                      ? 'bg-[#5A81FA] text-white shadow-xs'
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
                      ? 'bg-[#5A81FA] text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Bulanan
                </button>
              </div>
            </div>

            <UserTaskCurveChart
              tasks={tasks.filter((t) => t.status === 'SURAT_TERBIT')}
              mode={chartMode}
            />
          </div>

          {/* 2 Kartu Metrik Ringkas (Total Pegawai, Ringkasan Tugas) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Link
              to={`${basePrefix}/anggota`}
              className="group rounded-3xl bg-white p-5 shadow-[0_6px_24px_-8px_rgba(90,129,250,0.08)] hover:shadow-md transition flex flex-col justify-between gap-3"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#5A81FA]/10 text-[#5A81FA]">
                    <Users className="w-4 h-4" />
                  </span>
                  <span className="text-xs font-bold text-slate-700">Total Pegawai</span>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-[#5A81FA] transition" />
              </div>

              <div className="flex items-end gap-1.5 h-10 pt-1">
                {[38, 62, 50, 82, 68, 92, 74, 88].map((h, i) => (
                  <span
                    key={i}
                    className="flex-1 rounded-full bg-[#5A81FA]/20 group-hover:bg-[#5A81FA]/35 transition"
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

            <div className="rounded-3xl bg-white p-5 shadow-[0_6px_24px_-8px_rgba(90,129,250,0.08)] flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#5A81FA]/10 text-[#5A81FA]">
                    <FileText className="w-4 h-4" />
                  </span>
                  <span className="text-xs font-bold text-slate-700">Ringkasan Tugas</span>
                </div>
                <Link
                  to={`${basePrefix}/rekap-penugasan`}
                  className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#5A81FA] hover:underline"
                >
                  <span>Rekap</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              <UserMultiRingProgress
                total={summaryStats.manualInputTotal}
                items={[
                  { label: 'Total Surat', count: summaryStats.manualInputTotal, color: '#5A81FA' },
                ]}
              />
            </div>
          </div>

          {/* Daftar Ajuan Surat Tugas Terbaru (Floating Highlight Baris Aktif) */}
          <div className="flex-1 rounded-3xl bg-white p-5 sm:p-6 shadow-[0_6px_24px_-8px_rgba(90,129,250,0.08)] space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-800">
                  Rekap Penugasan Terbaru
                </h3>
                <p className="text-[11px] text-slate-400">
                  Klik baris untuk menyorot atau buka detail penugasan
                </p>
              </div>
              <Link
                to={`${basePrefix}/rekap-penugasan`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5F7FB] px-3 py-1.5 text-xs font-bold text-[#5A81FA] hover:bg-[#5A81FA] hover:text-white transition"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Lihat Rekap</span>
              </Link>
            </div>

            <div className="hidden md:grid grid-cols-12 gap-3 px-4 text-[11px] font-semibold text-slate-400">
              <span className="col-span-5">Perihal &amp; Nomor</span>
              <span className="col-span-3">Lokasi</span>
              <span className="col-span-2">Tanggal</span>
              <span className="col-span-2 text-right">Status</span>
            </div>

            <div className="space-y-2.5 max-h-[236px] overflow-y-auto pr-1">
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
                        ? 'bg-[#2C3D8F] text-white shadow-[0_14px_30px_-10px_rgba(44,61,143,0.45)]'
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
                  Belum ada rekap penugasan yang selesai dibuat.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* PANEL KANAN (4 Kolom — Status Interaktif, Kalender & Peta) */}
        <div className="xl:col-span-4 flex flex-col gap-5">
          <div className="rounded-3xl bg-white p-5 shadow-[0_6px_24px_-8px_rgba(90,129,250,0.08)] space-y-4">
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

          </div>

          {/* Peta Sebaran Penugasan */}
          <div className="flex-1 flex flex-col rounded-3xl bg-white p-5 shadow-[0_6px_24px_-8px_rgba(90,129,250,0.08)] gap-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-slate-700">Peta Sebaran Tugas</p>
              <Link
                to={`${basePrefix}/pemetaan`}
                className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#5A81FA] hover:underline"
              >
                Buka Peta <ArrowUpRight className="h-3 w-3" />
              </Link>
            </div>
            <div className="flex-1 flex flex-col overflow-hidden rounded-2xl bg-[#F8FAFD] shadow-[0_4px_16px_-8px_rgba(90,129,250,0.08)]">
              <PenugasanMap locations={mapLocations} height="flex-1 min-h-[200px]" defaultZoom={5} />
              <div className="flex items-center justify-between px-3.5 py-2.5 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-600">
                  <MapPin className="h-3.5 w-3.5 text-[#5A81FA]" />
                  {mapLocations.length} titik lokasi penugasan
                </span>
                <Link
                  to={`${basePrefix}/pemetaan`}
                  className="font-semibold text-[#5A81FA] hover:underline"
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
