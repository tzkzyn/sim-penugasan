import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import {
  Calendar,
  ChartNoAxesCombined,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileCheck,
  FileText,
  MapPin,
  Search,
  UploadCloud,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { usePengajuanCuti } from '@/hooks/usePengajuanCuti';
import { usePenugasan } from '@/context/PenugasanContext';
import { usePresensiStorage } from '@/hooks/usePresensiStorage';
import { DashboardAjuanDetailModal } from '@/components/ui/DashboardAjuanDetailModal';
import { DashboardDataStatusBar } from '@/components/ui/DashboardDataStatusBar';
import type { AjuanSuratTugas } from '@/types';
import {
  formatDate,
  formatLokasiDisplay,
  parseLocalDate,
} from '@/utils/formatter';
import {
  calculateTaskJP,
  getTaskDecisionTimeInfo,
  sortTasksNewestFirst,
} from '@/utils/penugasanHelpers';

export const DashboardPage = () => {
  const { user } = useAuth();
  const { myTasks: rawTasks } = usePenugasan();
  const tasks = useMemo(
    () => rawTasks.filter((t) => t.status === 'SURAT_TERBIT'),
    [rawTasks],
  );
  const { riwayatPresensi } = usePresensiStorage(user);
  const { cutiList } = usePengajuanCuti();

  const [searchQuery, setSearchQuery] = useState('');
  const [calendarMonth, setCalendarMonth] = useState<Date>(() => startOfMonth(new Date()));
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [selectedAjuan, setSelectedAjuan] = useState<AjuanSuratTugas | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const sortedTasks = useMemo(() => sortTasksNewestFirst(tasks), [tasks]);

  const filteredRecentTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedTasks
      .filter((item) => {
        if (!q) return true;
        return (
          item.perihal.toLowerCase().includes(q) ||
          item.nomorSurat.toLowerCase().includes(q) ||
          item.lokasiPenugasan.toLowerCase().includes(q)
        );
      })
      .slice(0, 12);
  }, [sortedTasks, searchQuery]);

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

  const myCutiSummary = useMemo(() => {
    const currentNip = (user?.nip || '').trim();
    const currentNama = (user?.nama || '').trim().toLowerCase();
    const mine = cutiList.filter((item) => {
      if (currentNip && currentNip !== '-' && item.nip.trim() === currentNip) return true;
      return Boolean(currentNama && item.nama.trim().toLowerCase() === currentNama);
    });
    return {
      disetujui: mine.filter((c) => c.status === 'DISETUJUI').length,
      menunggu: mine.filter((c) => c.status === 'MENUNGGU').length,
    };
  }, [cutiList, user]);

  const totalJp = useMemo(
    () => tasks.reduce((sum, t) => sum + calculateTaskJP(t.tanggalMulai, t.tanggalSelesai), 0),
    [tasks],
  );

  const belumLaporanTasks = useMemo(
    () =>
      sortedTasks.filter(
        (t) =>
          !t.fileLaporanUrl &&
          !t.fileLaporanNama &&
          !t.tanggalLaporan,
      ),
    [sortedTasks],
  );

  const sudahLaporCount = tasks.length - belumLaporanTasks.length;

  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(calendarMonth);
    const monthEnd = endOfMonth(calendarMonth);
    const gridStart = startOfWeek(monthStart, { weekStartsOn: 1 });
    const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });
    return eachDayOfInterval({ start: gridStart, end: gridEnd });
  }, [calendarMonth]);

  const getTasksForDate = (day: Date) =>
    sortedTasks.filter((t) => {
      const s = parseLocalDate(t.tanggalMulai);
      const e = parseLocalDate(t.tanggalSelesai) || s;
      if (!s || !e) return false;
      return isSameDay(day, s) || isSameDay(day, e) || (day >= s && day <= e);
    });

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

  const openTaskModal = (task: AjuanSuratTugas) => {
    setSelectedAjuan(task);
    setIsModalOpen(true);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <DashboardDataStatusBar />

      {/* Pengingat Penting Jika Ada Laporan Belum Diunggah */}
      {belumLaporanTasks.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-3xl bg-rose-50 border border-rose-200 p-5 text-rose-900">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-rose-100 text-rose-600 shrink-0">
              <UploadCloud className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm sm:text-base font-bold text-rose-800">
                Ada {belumLaporanTasks.length} Tugas yang Belum Dilaporkan
              </p>
              <p className="text-xs sm:text-sm text-rose-700 mt-0.5">
                Terbaru: <strong>{belumLaporanTasks[0].perihal}</strong> ({belumLaporanTasks[0].nomorSurat})
              </p>
            </div>
          </div>
          <Link
            to={`/user/upload-surat?id=${encodeURIComponent(belumLaporanTasks[0].id)}`}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-rose-600 px-5 py-3 text-xs sm:text-sm font-bold text-white shadow-xs hover:bg-rose-700 transition shrink-0"
          >
            Upload Laporan Sekarang
            <ChevronRight className="w-4 h-4" />
          </Link>
        </div>
      )}

      {/* 4 Kartu Ringkasan Sederhana (Termasuk Rekap JP) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link
          to="/user/arsip"
          className="rounded-3xl bg-white p-5 shadow-[0_6px_24px_-8px_rgba(90,129,250,0.08)] hover:shadow-md transition flex items-center justify-between gap-3"
        >
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Surat Tugas
            </p>
            <p className="text-3xl font-extrabold text-slate-900 mt-1">
              {tasks.length}
            </p>
            <p className="text-xs text-emerald-600 font-semibold mt-1">
              {sudahLaporCount} sudah dilaporkan
            </p>
          </div>
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F2F5FF] text-[#5A81FA] shrink-0">
            <FileText className="w-6 h-6" />
          </div>
        </Link>

        <Link
          to="/user/arsip"
          className="rounded-3xl bg-white p-5 shadow-[0_6px_24px_-8px_rgba(90,129,250,0.08)] hover:shadow-md transition flex items-center justify-between gap-3"
        >
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Rekap JP
            </p>
            <p className="text-3xl font-extrabold text-[#5A81FA] mt-1">
              {totalJp} <span className="text-base font-bold">JP</span>
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Dari {tasks.length} surat terbit
            </p>
          </div>
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F2F5FF] text-[#5A81FA] shrink-0">
            <ChartNoAxesCombined className="w-6 h-6" />
          </div>
        </Link>

        <Link
          to="/user/arsip?tab=belum-laporan"
          className="rounded-3xl bg-white p-5 shadow-[0_6px_24px_-8px_rgba(90,129,250,0.08)] hover:shadow-md transition flex items-center justify-between gap-3"
        >
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Belum Lapor
            </p>
            <p
              className={`text-3xl font-extrabold mt-1 ${
                belumLaporanTasks.length > 0 ? 'text-rose-600' : 'text-emerald-600'
              }`}
            >
              {belumLaporanTasks.length}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {belumLaporanTasks.length > 0 ? 'Klik untuk melihat daftar' : 'Semua tugas selesai'}
            </p>
          </div>
          <div
            className={`flex h-12 w-12 items-center justify-center rounded-2xl shrink-0 ${
              belumLaporanTasks.length > 0
                ? 'bg-rose-50 text-rose-600'
                : 'bg-emerald-50 text-emerald-600'
            }`}
          >
            <FileCheck className="w-6 h-6" />
          </div>
        </Link>

        <Link
          to="/user/absensi/kehadiran"
          className="rounded-3xl bg-white p-5 shadow-[0_6px_24px_-8px_rgba(90,129,250,0.08)] hover:shadow-md transition flex items-center justify-between gap-3"
        >
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Kehadiran &amp; Cuti
            </p>
            <p className="text-3xl font-extrabold text-slate-900 mt-1">
              {persentaseKehadiranReal}%
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {myCutiSummary.menunggu > 0
                ? `${myCutiSummary.menunggu} izin menunggu`
                : `Sisa cuti ${Math.max(12 - myCutiSummary.disetujui, 0)} hari`}
            </p>
          </div>
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 shrink-0">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </Link>
      </div>

      {/* Daftar Surat Tugas Terbaru (1 Klik Langsung Buka Detail) */}
      <div className="rounded-3xl bg-white p-5 sm:p-6 shadow-[0_6px_24px_-8px_rgba(90,129,250,0.08)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              Daftar Surat Tugas Anda
            </h2>
            <p className="text-xs text-slate-400">
              Klik surat tugas di bawah untuk melihat detail atau mencetak surat.
            </p>
          </div>
          <Link
            to="/user/arsip"
            className="inline-flex items-center gap-1.5 rounded-2xl bg-[#F2F5FF] px-4 py-2 text-xs font-bold text-[#5A81FA] hover:bg-[#5A81FA] hover:text-white transition self-start sm:self-auto"
          >
            Lihat Semua Arsip
            <ChevronRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama kegiatan, nomor surat, atau lokasi..."
            className="w-full rounded-2xl bg-[#F5F7FB] pl-11 pr-4 py-3 text-sm text-slate-700 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/25 transition"
          />
        </div>

        <div className="space-y-2.5 max-h-[330px] overflow-y-auto pr-1">
          {filteredRecentTasks.map((item) => {
            const decisionTime = getTaskDecisionTimeInfo(item);
            const hasLaporan = Boolean(
              item.fileLaporanUrl || item.fileLaporanNama || item.tanggalLaporan,
            );

            return (
              <div
                key={item.id}
                className="rounded-2xl bg-[#F8FAFD] hover:bg-[#F2F5FF]/70 p-4 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => openTaskModal(item)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openTaskModal(item);
                    }
                  }}
                  className="flex-1 min-w-0 space-y-1.5 cursor-pointer"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#5A81FA] bg-white px-2.5 py-0.5 rounded-lg">
                      {item.nomorSurat}
                    </span>
                    {hasLaporan ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                        <CheckCircle2 className="w-3 h-3" />
                        Sudah Dilaporkan
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full bg-rose-50 border border-rose-200/80 px-2.5 py-0.5 text-[11px] font-bold text-rose-600">
                        Belum Dilaporkan
                      </span>
                    )}
                  </div>

                  <p className="text-sm font-bold text-slate-900 truncate">
                    {item.perihal}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1 shrink-0">
                      <Calendar className="w-3.5 h-3.5 text-[#5A81FA]" />
                      {formatDate(item.tanggalMulai)}
                    </span>
                    <span className="inline-flex items-center gap-1 min-w-0">
                      <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                      <span className="truncate max-w-[200px] sm:max-w-[240px]">
                        {formatLokasiDisplay(item.lokasiPenugasan)}
                      </span>
                    </span>
                    {decisionTime && (
                      <span className="inline-flex items-center gap-1 text-slate-400 shrink-0">
                        <Clock className="w-3.5 h-3.5 text-[#5A81FA]" />
                        {decisionTime.label}: {decisionTime.formatted}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {!hasLaporan && (
                    <Link
                      to={`/user/upload-surat?id=${encodeURIComponent(item.id)}`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-600 hover:bg-rose-100 transition"
                    >
                      <UploadCloud className="w-3.5 h-3.5" />
                      Upload Laporan
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => openTaskModal(item)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#5A81FA] px-4 py-2 text-xs font-bold text-white hover:bg-[#466BE0] transition cursor-pointer"
                  >
                    Lihat Detail
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}

          {filteredRecentTasks.length === 0 && (
            <div className="rounded-2xl bg-[#F8FAFD] py-10 text-center text-sm text-slate-400">
              Belum ada surat tugas yang sesuai pencarian Anda.
            </div>
          )}
        </div>
      </div>

      {/* Kalender Biasa (Bulanan) */}
      <div className="rounded-3xl bg-white p-5 sm:p-6 shadow-[0_6px_24px_-8px_rgba(90,129,250,0.08)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F2F5FF] text-[#5A81FA]">
              <Calendar className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 capitalize">
                {format(calendarMonth, 'MMMM yyyy', { locale: idLocale })}
              </h2>
              <p className="text-xs text-slate-400">
                Tanggal bertitik biru menandakan ada jadwal dinas.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCalendarMonth((prev) => subMonths(prev, 1))}
              aria-label="Bulan sebelumnya"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F5F7FB] text-slate-600 hover:bg-[#F2F5FF] hover:text-[#5A81FA] transition cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                setCalendarMonth(startOfMonth(now));
                setSelectedDate(now);
              }}
              className="rounded-xl bg-[#F2F5FF] px-3 py-2 text-xs font-bold text-[#2C3D8F] hover:bg-[#CDDEFF]/70 transition cursor-pointer"
            >
              Hari Ini
            </button>
            <button
              type="button"
              onClick={() => setCalendarMonth((prev) => addMonths(prev, 1))}
              aria-label="Bulan berikutnya"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F5F7FB] text-slate-600 hover:bg-[#F2F5FF] hover:text-[#5A81FA] transition cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center">
          {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((hari) => (
            <div
              key={hari}
              className="py-2 text-[11px] font-bold uppercase tracking-wider text-slate-400"
            >
              {hari}
            </div>
          ))}

          {calendarDays.map((day) => {
            const inCurrentMonth = isSameMonth(day, calendarMonth);
            const selected = isSameDay(day, selectedDate);
            const today = isToday(day);
            const dayTasks = getTasksForDate(day);
            const hasTask = dayTasks.length > 0;

            return (
              <button
                key={day.toISOString()}
                type="button"
                onClick={() => setSelectedDate(day)}
                className={`relative flex flex-col items-center justify-center h-11 rounded-xl text-sm font-semibold transition cursor-pointer ${
                  selected
                    ? 'bg-[#5A81FA] text-white shadow-xs'
                    : today
                      ? 'bg-[#F2F5FF] text-[#5A81FA] font-bold ring-1 ring-[#5A81FA]/30'
                      : inCurrentMonth
                        ? 'text-slate-700 hover:bg-[#F5F7FB]'
                        : 'text-slate-300 hover:bg-slate-50'
                }`}
              >
                <span>{format(day, 'd')}</span>
                {hasTask && (
                  <span
                    className={`mt-0.5 h-1.5 w-1.5 rounded-full ${
                      selected ? 'bg-white' : 'bg-[#5A81FA]'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Info Tanggal Terpilih */}
        <div className="rounded-2xl bg-[#F8FAFD] p-4 space-y-2">
          <p className="text-xs font-bold text-slate-700">
            Jadwal pada {format(selectedDate, 'dd MMMM yyyy', { locale: idLocale })}:
          </p>
          {tasksOnSelectedDate.length > 0 ? (
            <div className="space-y-2">
              {tasksOnSelectedDate.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => openTaskModal(t)}
                  className="w-full text-left flex items-center justify-between gap-3 rounded-xl bg-white px-3.5 py-2.5 text-xs hover:bg-[#F2F5FF] transition cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-slate-800 truncate">{t.perihal}</p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {t.nomorSurat} • {formatLokasiDisplay(t.lokasiPenugasan)}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#5A81FA] shrink-0" />
                </button>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400">
              Tidak ada jadwal dinas pada tanggal ini.
            </p>
          )}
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
