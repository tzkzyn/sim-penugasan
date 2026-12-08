import { useState, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { usePokja } from '@/hooks/usePokja';
import { usePenugasan } from '@/context/PenugasanContext';
import { PegawaiAvatar } from '@/components/ui/PegawaiAvatar';
import { DashboardAjuanDetailModal } from '@/components/ui/DashboardAjuanDetailModal';
import type { AjuanSuratTugas } from '@/types';
import { formatLokasiDisplay, getAdminBasePath, parseLocalDate } from '@/utils/formatter';
import {
  buildUnitKerjaOptions,
  getTaskDecisionTimeInfo,
  sortTasksNewestFirst,
} from '@/utils/penugasanHelpers';
import {
  Activity,
  Search,
  Filter,
  Calendar,
  MapPin,
  Clock,
  ArrowRight,
  TrendingUp,
  ShieldCheck,
  AlertTriangle,
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
} from 'lucide-react';
import { format, differenceInDays } from 'date-fns';
import { id } from 'date-fns/locale';

export const MonitoringTugasPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const basePrefix = getAdminBasePath(user?.role);
  const { tasks: rawTasks } = usePenugasan();
  const tasks = useMemo(() => rawTasks.filter((t) => t.status !== 'DRAFT'), [rawTasks]);
  const { pokjas } = usePokja();
  const unitOptions = useMemo(
    () => buildUnitKerjaOptions(pokjas, tasks.map((t) => t.unitKerja)),
    [pokjas, tasks],
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [unitFilter, setUnitFilter] = useState('ALL');
  const [sortOrder, setSortOrder] = useState<'NEWEST' | 'OLDEST'>('NEWEST');
  const [detailTask, setDetailTask] = useState<AjuanSuratTugas | null>(null);
  const [statusFilter, setStatusFilter] = useState(() => {
    const initial = searchParams.get('status');
    if (initial === 'PROSES' || initial === 'PERSETUJUAN_PIMPINAN' || initial === 'VERIFIKASI_SUBBAGIAN') {
      return 'PROSES';
    }
    return initial === 'SURAT_TERBIT' || initial === 'DITOLAK' ? initial : 'ALL';
  });

  const filteredTasks = useMemo(() => {
    const filtered = tasks.filter((task) => {
      const matchSearch =
        task.perihal.toLowerCase().includes(searchTerm.toLowerCase()) ||
        task.nomorSurat.toLowerCase().includes(searchTerm.toLowerCase()) ||
        task.lokasiPenugasan.toLowerCase().includes(searchTerm.toLowerCase()) ||
        task.pegawaiDitugaskan.some((p) => p.nama.toLowerCase().includes(searchTerm.toLowerCase()));

      const matchUnit = unitFilter === 'ALL' || task.unitKerja === unitFilter;
      const matchStatus =
        statusFilter === 'ALL'
          ? true
          : statusFilter === 'PROSES'
            ? task.status === 'VERIFIKASI_SUBBAGIAN' || task.status === 'PERSETUJUAN_PIMPINAN'
            : task.status === statusFilter;

      return matchSearch && matchUnit && matchStatus;
    });
    const sorted = sortTasksNewestFirst(filtered);
    return sortOrder === 'OLDEST' ? [...sorted].reverse() : sorted;
  }, [tasks, searchTerm, unitFilter, statusFilter, sortOrder]);

  // Statistics
  const stats = useMemo(() => {
    const total = tasks.length;
    const active = tasks.filter((t) => t.status === 'SURAT_TERBIT').length;
    const pending = tasks.filter((t) => t.status === 'VERIFIKASI_SUBBAGIAN' || t.status === 'PERSETUJUAN_PIMPINAN').length;
    return { total, active, pending };
  }, [tasks]);

  // Calculate progress percentage based on date or status
  const [nowMs] = useState(() => Date.now());
  const calculateProgress = (task: typeof tasks[0]) => {
    if (task.status === 'SURAT_TERBIT') {
      const startDate = parseLocalDate(task.tanggalMulai);
      const endDate = parseLocalDate(task.tanggalSelesai || task.tanggalMulai);
      if (!startDate) return 20;
      const start = startDate.getTime();
      const end = endDate ? endDate.getTime() + (24 * 60 * 60 * 1000 - 1) : start;
      if (end <= start) return nowMs >= start ? 100 : 20;
      if (nowMs <= start) return 20;
      if (nowMs >= end) return 100;
      const pct = Math.round(((nowMs - start) / (end - start)) * 100);
      return Math.min(Math.max(pct, 25), 90);
    }
    if (task.status === 'PERSETUJUAN_PIMPINAN') return 60;
    if (task.status === 'VERIFIKASI_SUBBAGIAN') return 40;
    return 15;
  };

  return (
    <div className="max-w-[1400px] mx-auto space-y-6">
      {/* Title & Action */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#5A81FA] text-white flex items-center justify-center shadow-sm shadow-[#5A81FA]/25 shrink-0">
            {isSuperAdmin ? <ShieldCheck className="h-5 w-5" /> : <Activity className="h-5 w-5" />}
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900 tracking-tight">
              {isSuperAdmin ? 'Status Ajuan Penugasan Global' : 'Status Ajuan Penugasan'}
            </h1>
            <p className="text-xs text-slate-400">
              {isSuperAdmin
                ? 'Audit dan pantau pergerakan dinas seluruh pegawai dan surat tugas lintas unit kerja.'
                : 'Pantau progres operasional surat tugas, lokasi tim lapangan, dan persentase realisasi.'}
            </p>
          </div>
        </div>
        {!isSuperAdmin && (
          <button
            type="button"
            onClick={() => navigate(`${basePrefix}/tugas/buat`)}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#5A81FA] px-5 py-2.5 text-xs font-bold text-white shadow-[0_8px_20px_-6px_rgba(90,129,250,0.45)] hover:bg-[#466BE0] transition cursor-pointer shrink-0"
          >
            + Buat Tugas Baru
          </button>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-3xl bg-white p-5 shadow-[0_6px_24px_-8px_rgba(90,129,250,0.08)]">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Penugasan</p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">{stats.total}</p>
            </div>
            <div className="rounded-2xl bg-[#5A81FA]/10 p-3 text-[#5A81FA]">
              <TrendingUp className="h-5 w-5" />
            </div>
          </div>
          <p className="text-[11px] text-slate-400 mt-3">Akumulasi seluruh surat tugas tercatat</p>
        </div>

        <div className="rounded-3xl bg-white p-5 shadow-[0_6px_24px_-8px_rgba(90,129,250,0.08)]">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Sedang Bertugas</p>
              <p className="text-2xl font-extrabold text-emerald-600 mt-1">{stats.active}</p>
            </div>
            <div className="rounded-2xl bg-emerald-50 p-3 text-emerald-600">
              <Activity className="h-5 w-5" />
            </div>
          </div>
          <p className="text-[11px] text-slate-400 mt-3">Surat terbit &amp; tim aktif di lokasi</p>
        </div>

        <div className="rounded-3xl bg-white p-5 shadow-[0_6px_24px_-8px_rgba(90,129,250,0.08)]">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Proses Persetujuan</p>
              <p className="text-2xl font-extrabold text-amber-600 mt-1">{stats.pending}</p>
            </div>
            <div className="rounded-2xl bg-amber-50 p-3 text-amber-600">
              <Clock className="h-5 w-5" />
            </div>
          </div>
          <p className="text-[11px] text-slate-400 mt-3">Menunggu persetujuan akun Approval</p>
        </div>
      </div>

      {/* Filter and Search Bar Mengambang */}
      <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Cari perihal, nomor surat, lokasi, atau nama pegawai..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full rounded-2xl bg-white pl-11 pr-4 py-2.5 text-xs sm:text-sm text-slate-700 placeholder:text-slate-400 shadow-[0_4px_16px_-6px_rgba(90,129,250,0.1)] focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/25"
          />
        </div>

        <div className="flex flex-wrap gap-2 items-center">
          <div className="hidden sm:flex items-center gap-1.5 text-xs font-semibold text-slate-400 px-2">
            <Filter className="h-3.5 w-3.5" />
          </div>
          <select
            value={unitFilter}
            onChange={(e) => setUnitFilter(e.target.value)}
            className="rounded-2xl bg-white px-4 py-2.5 text-xs font-semibold text-slate-600 shadow-[0_4px_16px_-6px_rgba(90,129,250,0.1)] focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/25 cursor-pointer"
          >
            <option value="ALL">Semua Unit Kerja</option>
            {unitOptions.map((unit) => (
              <option key={unit.kode} value={unit.kode}>
                {unit.kode}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-2xl bg-white px-4 py-2.5 text-xs font-semibold text-slate-600 shadow-[0_4px_16px_-6px_rgba(90,129,250,0.1)] focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/25 cursor-pointer"
          >
            <option value="ALL">Semua Status</option>
            <option value="PROSES">Menunggu Approval</option>
            <option value="SURAT_TERBIT">Surat Terbit (Aktif)</option>
            <option value="DITOLAK">Ditolak</option>
          </select>

          <button
            type="button"
            onClick={() => setSortOrder((prev) => (prev === 'NEWEST' ? 'OLDEST' : 'NEWEST'))}
            aria-label={sortOrder === 'NEWEST' ? 'Urutkan: Terbaru' : 'Urutkan: Terlama'}
            title={sortOrder === 'NEWEST' ? 'Urutan saat ini: Terbaru (klik untuk Terlama)' : 'Urutan saat ini: Terlama (klik untuk Terbaru)'}
            className={`inline-flex items-center gap-1.5 rounded-2xl px-3.5 py-2.5 text-xs font-semibold shadow-[0_4px_16px_-6px_rgba(90,129,250,0.1)] transition cursor-pointer ${
              sortOrder === 'OLDEST'
                ? 'bg-[#F2F5FF] text-[#5A81FA]'
                : 'bg-white text-slate-600 hover:text-[#5A81FA]'
            }`}
          >
            {sortOrder === 'NEWEST' ? (
              <>
                <ArrowDownWideNarrow className="h-3.5 w-3.5" />
                <span>Terbaru</span>
              </>
            ) : (
              <>
                <ArrowUpNarrowWide className="h-3.5 w-3.5" />
                <span>Terlama</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Task Monitoring Cards Grid */}
      <div className="grid gap-4 md:grid-cols-2">
        {filteredTasks.length > 0 ? (
          filteredTasks.map((task) => {
            const progress = calculateProgress(task);
            const decisionTime = getTaskDecisionTimeInfo(task);
            const startDate = parseLocalDate(task.tanggalMulai);
            const endDate = parseLocalDate(task.tanggalSelesai || task.tanggalMulai);
            const totalDays =
              startDate && endDate
                ? Math.max(differenceInDays(endDate, startDate) + 1, 1)
                : 1;

            return (
              <div
                key={task.id}
                className="rounded-3xl bg-white p-5 sm:p-6 shadow-[0_6px_24px_-8px_rgba(90,129,250,0.08)] hover:shadow-md transition-shadow flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <span className="font-mono text-xs font-bold text-[#5A81FA] bg-[#F5F7FB] px-3 py-1 rounded-xl">
                      {task.isExternalSinde || task.nomorSurat.startsWith('MON-ST/')
                        ? 'Surat diterbitkan oleh SINDE'
                        : task.nomorSurat}
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2.5 py-1 rounded-full border ${
                        task.status === 'SURAT_TERBIT'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : task.status === 'DITOLAK'
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : task.status === 'PERSETUJUAN_PIMPINAN' || task.status === 'VERIFIKASI_SUBBAGIAN'
                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : 'bg-slate-100 text-slate-600 border-slate-200'
                      }`}
                    >
                      {task.status === 'DITOLAK'
                        ? 'Ditolak'
                        : task.status === 'PERSETUJUAN_PIMPINAN' || task.status === 'VERIFIKASI_SUBBAGIAN'
                        ? 'Menunggu Approval'
                        : task.status.replace(/_/g, ' ')}
                    </span>
                  </div>

                  <h3 className="font-bold text-slate-900 text-base mt-3 line-clamp-2">
                    {task.perihal}
                  </h3>

                  <div className="mt-3 space-y-2 text-xs text-slate-600">
                    <div className="flex items-center gap-2 text-slate-500">
                      <MapPin className="h-4 w-4 text-rose-500 shrink-0" />
                      <span className="truncate">{task.lokasiPenugasan}</span>
                      {task.lokasiSpesifik && <span className="text-slate-400">({task.lokasiSpesifik})</span>}
                    </div>

                    <div className="flex items-center gap-2 text-slate-500">
                      <Calendar className="h-4 w-4 text-[#5A81FA] shrink-0" />
                      <span>
                        {startDate ? format(startDate, 'dd MMM', { locale: id }) : '-'} -{' '}
                        {endDate ? format(endDate, 'dd MMM yyyy', { locale: id }) : '-'} ({totalDays} Hari)
                      </span>
                    </div>
                  </div>

                  {/* Assigned Personnel */}
                  <div className="mt-4 pt-3 border-t border-slate-100">
                    <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2">
                      Tim Ditugaskan ({task.pegawaiDitugaskan.length} Pegawai):
                    </p>
                    <div className="flex items-center gap-2 flex-wrap">
                      {task.pegawaiDitugaskan.slice(0, 3).map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center gap-2 bg-[#F8FAFD] rounded-full py-1 px-2.5 text-xs font-medium text-slate-700"
                        >
                          <PegawaiAvatar
                            nama={p.nama}
                            src={p.fotoAvatar}
                            className="h-5 w-5"
                            textClassName="text-[9px]"
                          />
                          <span className="truncate max-w-[120px]">{p.nama}</span>
                        </div>
                      ))}
                      {task.pegawaiDitugaskan.length > 3 && (
                        <span className="text-xs font-semibold text-slate-500">
                          +{task.pegawaiDitugaskan.length - 3} lainnya
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Alasan Penolakan / Progress Bar */}
                  {task.status === 'DITOLAK' ? (
                    <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-800 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 font-bold text-rose-700">
                        <span className="inline-flex items-center gap-1.5">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          Alasan Penolakan
                        </span>
                        {decisionTime && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600">
                            <Clock className="h-3 w-3" /> {decisionTime.label}: {decisionTime.formatted}
                          </span>
                        )}
                      </div>
                      <p className="text-rose-700 leading-relaxed">
                        {task.alasanPenolakan || 'Tidak ada catatan alasan penolakan.'}
                      </p>
                    </div>
                  ) : (
                    <div className="mt-4 space-y-2">
                      {decisionTime && (
                        <div className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5F7FB] px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                          <Clock className="h-3 w-3 text-[#5A81FA]" />
                          <span>
                            {decisionTime.label}: {decisionTime.formatted}
                          </span>
                        </div>
                      )}
                      <div>
                        <div className="flex justify-between items-center text-xs mb-1">
                          <span className="font-semibold text-slate-600">Progres Penugasan</span>
                          <span className="font-bold text-[#5A81FA]">{progress}%</span>
                        </div>
                        <div className="h-2 w-full bg-[#F5F7FB] rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              task.status === 'SURAT_TERBIT'
                                ? 'bg-emerald-500'
                                : 'bg-[#F97316]'
                            }`}
                            style={{ width: `${progress}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Footer Action */}
                <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-[11px] font-medium text-slate-400">Unit: {task.unitKerja}</span>
                  {task.status === 'SURAT_TERBIT' ? (
                    <button
                      type="button"
                      onClick={() =>
                        navigate(
                          `${basePrefix}/arsip?id=${encodeURIComponent(task.id)}&q=${encodeURIComponent(task.nomorSurat || task.perihal)}`,
                        )
                      }
                      className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 hover:underline transition cursor-pointer"
                    >
                      Lihat di Arsip <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  ) : isSuperAdmin ? (
                    <button
                      type="button"
                      onClick={() => setDetailTask(task)}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#5A81FA] hover:underline transition cursor-pointer"
                    >
                      Lihat Detail <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => navigate(`${basePrefix}/tugas/edit?id=${task.id}`)}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#5A81FA] hover:underline transition cursor-pointer"
                    >
                      Kelola Tugas <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        ) : (
          <div className="col-span-full rounded-3xl bg-white p-12 text-center text-slate-400 shadow-[0_6px_24px_-8px_rgba(90,129,250,0.08)]">
            <Activity className="mx-auto h-10 w-10 text-slate-300 mb-3" />
            <p className="text-base font-semibold text-slate-600">Tidak ada penugasan yang sesuai</p>
            <p className="text-xs text-slate-400 mt-1">Coba sesuaikan kata kunci pencarian atau filter unit kerja.</p>
          </div>
        )}
      </div>

      <DashboardAjuanDetailModal
        ajuan={detailTask}
        isOpen={Boolean(detailTask)}
        onClose={() => setDetailTask(null)}
        formatLokasiDisplay={formatLokasiDisplay}
      />
    </div>
  );
};
