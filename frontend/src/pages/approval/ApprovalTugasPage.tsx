import { useMemo, useState } from 'react';
import { usePenugasan } from '@/context/PenugasanContext';
import { usePokja } from '@/hooks/usePokja';
import { PegawaiAvatar } from '@/components/ui/PegawaiAvatar';
import type { AjuanSuratTugas, WorkflowStep } from '@/types';
import { formatLocalTimestamp, formatMonthYear } from '@/utils/formatter';
import {
  buildUnitKerjaOptions,
  detectScheduleConflicts,
  downloadFileUrl,
  formatJamRange,
  getKategoriLabel,
  getPegawaiDinasStats,
  resolveKategoriTemplate,
  sortTasksNewestFirst,
  type ScheduleConflict,
} from '@/utils/penugasanHelpers';
import { TaskLaunchTimestampInfo, TaskNewTodayBadge } from '@/components/ui/TaskLaunchTimestampInfo';
import {
  FileText, CheckCircle2, XCircle, Clock, Eye, Download,
  MapPin, Calendar as CalendarIcon, X,
  AlertTriangle, Search,
} from 'lucide-react';
import { ApprovalConfirmModal } from '@/components/approval/ApprovalConfirmModal';
import { ApprovalRejectModal } from '@/components/approval/ApprovalRejectModal';
import { CetakSuratTugasModal } from '@/components/ui/CetakSuratTugasModal';

export const ApprovalTugasPage = () => {
  const { tasks, updateTask, updateTaskStatus } = usePenugasan();
  const { pokjas } = usePokja();
  const unitOptions = useMemo(
    () => buildUnitKerjaOptions(pokjas, tasks.map((t) => t.unitKerja)),
    [pokjas, tasks],
  );
  const [selectedUnit, setSelectedUnit] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [confirmApproveId, setConfirmApproveId] = useState<string | null>(null);
  const [rejectModalTask, setRejectModalTask] = useState<AjuanSuratTugas | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [selectedSuratForA4, setSelectedSuratForA4] = useState<AjuanSuratTugas | null>(null);
  const [actionMsg, setActionMsg] = useState<string>('');

  // Ambil data surat tugas berdasarkan unit kerja & kata kunci pencarian
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const myUnitData = tasks.filter((t) => {
    if (selectedUnit !== 'ALL' && t.unitKerja !== selectedUnit) return false;
    if (!normalizedQuery) return true;
    const matchNomor = (t.nomorSurat || '').toLowerCase().includes(normalizedQuery);
    const matchPerihal = (t.perihal || '').toLowerCase().includes(normalizedQuery);
    const matchLokasi = (t.lokasiPenugasan || '').toLowerCase().includes(normalizedQuery);
    const matchPegawai = t.pegawaiDitugaskan.some((p) =>
      p.nama.toLowerCase().includes(normalizedQuery),
    );
    return matchNomor || matchPerihal || matchLokasi || matchPegawai;
  });

  const pendingApprovals = myUnitData.filter(
    (t) => t.status === 'VERIFIKASI_SUBBAGIAN' || t.status === 'PERSETUJUAN_PIMPINAN',
  );

  const displayData = sortTasksNewestFirst(pendingApprovals);

  // Group data by Month and Year
  const groupedData = displayData.reduce((acc, curr) => {
    const monthYear = formatMonthYear(curr.tanggalMulai);
    if (!acc[monthYear]) {
      acc[monthYear] = [];
    }
    acc[monthYear].push(curr);
    return acc;
  }, {} as Record<string, typeof displayData>);

  const sortedGroups = Object.keys(groupedData).sort((a, b) => {
    const [monthA, yearA] = a.split(' ');
    const [monthB, yearB] = b.split(' ');
    const months = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    const dateA = new Date(parseInt(yearA), months.indexOf(monthA), 1);
    const dateB = new Date(parseInt(yearB), months.indexOf(monthB), 1);
    return dateB.getTime() - dateA.getTime();
  });

  const conflictPendingCount = pendingApprovals.filter(
    (t) => detectScheduleConflicts(t, tasks).length > 0,
  ).length;

  const handleApprove = async (id: string) => {
    setConfirmApproveId(null);
    try {
      await updateTaskStatus(id, 'SURAT_TERBIT');
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : 'Persetujuan surat tugas ditolak oleh server.');
    }
  };

  const handleReject = async (id: string, reason?: string): Promise<boolean> => {
    const target = tasks.find((t) => t.id === id);
    try {
      if (reason && target) {
        const updatedWorkflow: WorkflowStep[] = (target.workflow || []).map((w) =>
          w.stage === 'PERSETUJUAN_PIMPINAN'
            ? {
                ...w,
                status: 'REJECTED',
                tanggal: formatLocalTimestamp(),
                catatan: reason,
              }
            : w,
        );
        await updateTask(id, {
          status: 'DITOLAK',
          alasanPenolakan: reason,
          ditolakAt: new Date().toISOString(),
          workflow: updatedWorkflow,
        });
      } else {
        await updateTaskStatus(id, 'DITOLAK');
      }
      setConfirmApproveId(null);
      return true;
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : 'Penolakan surat tugas gagal disimpan ke server.');
      return false;
    }
  };

  const handleRejectBentrok = async (
    tugas: AjuanSuratTugas,
    conflicts: ScheduleConflict[],
  ) => {
    const names = Array.from(new Set(conflicts.map((c) => c.pegawai.nama))).join(', ');
    const nos = Array.from(new Set(conflicts.map((c) => c.conflictingTask.nomorSurat))).join(', ');
    const reason = `Ditolak karena bentrok jadwal (tanggal & jam sama) untuk ${names} dengan surat ${nos}. Harus ganti orangnya lalu kirim ulang.`;
    const rejected = await handleReject(tugas.id, reason);
    if (rejected) {
      setActionMsg(`Surat ${tugas.nomorSurat} ditolak otomatis karena bentrok jadwal (${names}).`);
    }
  };

  const confirmTargetTask = confirmApproveId
    ? tasks.find((t) => t.id === confirmApproveId) || null
    : null;
  const confirmTargetConflicts = confirmTargetTask
    ? detectScheduleConflicts(confirmTargetTask, tasks)
    : [];

  return (
    <div className="max-w-[1400px] mx-auto space-y-5">
      {/* Header section */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-2xl bg-[#5A81FA] text-white flex items-center justify-center shadow-sm shadow-[#5A81FA]/25 shrink-0">
          <FileText className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">Persetujuan Surat Tugas</h1>
          <p className="text-xs text-slate-500">
            Tinjau dan proses pengajuan surat tugas dari unit kerja Anda.
          </p>
        </div>
      </div>

      {conflictPendingCount > 0 && (
        <div className="flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50/80 px-4 py-3 text-xs font-semibold text-rose-800">
          <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
          <span>
            Terdapat {conflictPendingCount} pengajuan yang jadwalnya bentrok dengan penugasan lain. Mohon tinjau atau tolak pengajuan tersebut.
          </span>
        </div>
      )}

      {actionMsg && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-800">
          <span>{actionMsg}</span>
          <button
            type="button"
            onClick={() => setActionMsg('')}
            className="rounded p-1 hover:bg-amber-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* List Section */}
      <div className="bg-white rounded-3xl p-5 shadow-[0_6px_24px_-8px_rgba(90,129,250,0.08)] space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div className="inline-flex items-center gap-2">
            <span className="text-sm font-bold text-slate-800">Antrean Menunggu ACC</span>
            <span className="inline-flex items-center justify-center bg-[#F2F5FF] text-[#5A81FA] text-xs font-bold px-2.5 py-0.5 rounded-full border border-[#CDDEFF]">
              {pendingApprovals.length}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 w-full lg:w-auto">
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari surat atau pegawai..."
                className="w-full rounded-xl bg-[#F5F7FB] pl-10 pr-3.5 py-2 text-xs sm:text-sm text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/25"
              />
            </div>

            <select
              aria-label="Filter unit kerja"
              value={selectedUnit}
              onChange={(e) => setSelectedUnit(e.target.value)}
              className="w-full sm:w-44 rounded-xl bg-[#F5F7FB] px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-600 focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/25 cursor-pointer"
            >
              <option value="ALL">Semua Unit Kerja</option>
              {unitOptions.map((unit) => (
                <option key={unit.kode} value={unit.kode}>
                  {unit.kode}
                </option>
              ))}
            </select>
          </div>
        </div>

        {sortedGroups.length > 0 ? (
          <div className="space-y-5">
            {sortedGroups.map((groupMonth) => (
              <div key={groupMonth} className="space-y-2.5">
                <p className="px-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  {groupMonth}
                </p>

                <div className="space-y-2.5">
                  {groupedData[groupMonth].map((tugas) => {
                    const tugasConflicts =
                      tugas.status === 'DITOLAK'
                        ? []
                        : detectScheduleConflicts(tugas, tasks);
                    const kategori = resolveKategoriTemplate(
                      tugas.pegawaiDitugaskan.length,
                      tugas.kategoriTemplate,
                    );
                    const fileUntukDiunduh = tugas.filePerbaikanUrl || tugas.fileDraftUrl;
                    const namaFileUntukDiunduh =
                      tugas.filePerbaikanNama ||
                      tugas.fileDraftNama ||
                      `Perbaikan_${(tugas.nomorSurat || tugas.id).replace(/[^a-zA-Z0-9._-]/g, '_')}.docx`;

                    return (
                      <div
                        key={tugas.id}
                        className="rounded-2xl bg-[#F8FAFD] hover:bg-[#F2F5FF]/60 p-5 transition-all space-y-4"
                      >
                        {/* Baris Atas: Judul, Nomor Surat & Status */}
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div className="flex items-start gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-xl bg-white text-[#5A81FA] shadow-2xs flex items-center justify-center shrink-0">
                              <FileText className="w-4 h-4" />
                            </div>
                            <div className="min-w-0 space-y-1.5">
                              <p className="text-sm sm:text-base font-bold text-slate-900 leading-snug">
                                {tugas.perihal}
                              </p>
                              <div className="flex flex-wrap items-center gap-2">
                                {!(tugas.isExternalSinde || tugas.nomorSurat.startsWith('MON-ST/')) ? (
                                  <span className="font-mono text-xs font-bold text-[#5A81FA]">
                                    {tugas.nomorSurat}
                                  </span>
                                ) : (
                                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                                    Surat diterbitkan oleh SINDE
                                  </span>
                                )}
                                <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 border border-slate-200/80">
                                  {tugas.unitKerja}
                                </span>
                                <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 border border-slate-200/80">
                                  {getKategoriLabel(kategori)}
                                </span>
                                <TaskNewTodayBadge task={tugas} />
                              </div>
                              <TaskLaunchTimestampInfo task={tugas} showPengaju compact />
                              {tugas.filePerbaikanNama && (
                                <p className="text-xs font-semibold text-[#5A81FA]">
                                  File Perbaikan: {tugas.filePerbaikanNama}
                                </p>
                              )}
                            </div>
                          </div>

                          <span className="inline-flex items-center gap-1.5 self-start px-3 py-1 rounded-full bg-amber-50 text-amber-700 text-xs font-bold border border-amber-200/70 whitespace-nowrap shrink-0">
                            <Clock className="w-3.5 h-3.5" />
                            Perlu Review
                          </span>
                        </div>

                        {/* Baris Tengah: Pelaksanaan & Pegawai Ditugaskan */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div className="rounded-xl bg-white p-3.5 border border-slate-200/60 space-y-2">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                              Pelaksanaan
                            </p>
                            <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                              <CalendarIcon className="w-3.5 h-3.5 text-[#5A81FA] shrink-0" />
                              <span>
                                {tugas.tanggalMulai}
                                {tugas.tanggalSelesai && tugas.tanggalSelesai !== tugas.tanggalMulai
                                  ? ` s/d ${tugas.tanggalSelesai}`
                                  : ''}
                              </span>
                              <span className="text-[#5A81FA]">
                                • {formatJamRange(tugas.jamMulai, tugas.jamSelesai)}
                              </span>
                            </div>
                            <div className="flex items-start gap-2 text-xs text-slate-500">
                              <MapPin className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                              <span>{tugas.lokasiPenugasan}</span>
                            </div>
                          </div>

                          <div className="rounded-xl bg-white p-3.5 border border-slate-200/60 space-y-2">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                              Pegawai Ditugaskan ({tugas.pegawaiDitugaskan.length})
                            </p>
                            <div className="space-y-1.5">
                              {tugas.pegawaiDitugaskan.slice(0, 3).map((peg, idx) => {
                                const pegStats = getPegawaiDinasStats(
                                  peg,
                                  tasks,
                                  tugas.tanggalMulai,
                                );
                                const isConflictingPerson = tugasConflicts.some(
                                  (c) => c.pegawai.id === peg.id || c.pegawai.nama === peg.nama,
                                );
                                return (
                                  <div
                                    key={idx}
                                    className={`flex items-center justify-between gap-2 text-xs ${
                                      isConflictingPerson ? 'text-rose-700 font-bold' : 'text-slate-700'
                                    }`}
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      <PegawaiAvatar
                                        nama={peg.nama}
                                        src={peg.fotoAvatar}
                                        className="h-5 w-5 ring-1 ring-slate-200 shrink-0"
                                        textClassName="text-[9px]"
                                      />
                                      <span className="font-medium truncate">{peg.nama}</span>
                                    </div>
                                    <span className="rounded-md bg-[#F2F5FF] px-2 py-0.5 text-[10px] font-semibold text-[#5A81FA] border border-[#CDDEFF]/70 whitespace-nowrap shrink-0">
                                      {pegStats.totalDinas}x (Mgg:{pegStats.dinasMingguIni} | Bln:{pegStats.dinasBulanIni})
                                    </span>
                                  </div>
                                );
                              })}
                              {tugas.pegawaiDitugaskan.length > 3 && (
                                <p className="text-[11px] font-medium text-slate-500">
                                  +{tugas.pegawaiDitugaskan.length - 3} pegawai lainnya
                                </p>
                              )}
                            </div>
                          </div>
                        </div>

                        {tugasConflicts.length > 0 && (
                          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-800 flex flex-wrap items-center gap-2">
                            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                            <span>Bentrok Jadwal:</span>
                            <span className="font-normal text-rose-700">
                              {tugasConflicts[0].pegawai.nama} &bull; {tugasConflicts[0].conflictingTask.nomorSurat}
                            </span>
                          </div>
                        )}

                        {/* Baris Bawah: Aksi Jelas & Tidak Bertabrakan */}
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200/70">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedSuratForA4(tugas)}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-[#5A81FA] hover:text-[#5A81FA] transition cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Tinjau / Cetak Surat
                            </button>
                            {fileUntukDiunduh && (
                              <button
                                type="button"
                                onClick={() => downloadFileUrl(fileUntukDiunduh, namaFileUntukDiunduh)}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-[#5A81FA] hover:text-[#5A81FA] transition cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                                Unduh Word
                              </button>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            {tugasConflicts.length > 0 ? (
                              <button
                                type="button"
                                onClick={() => handleRejectBentrok(tugas, tugasConflicts)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 transition cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                Tolak (Bentrok)
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRejectReason('');
                                    setRejectModalTask(tugas);
                                  }}
                                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 transition cursor-pointer"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  Tolak
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmApproveId(tugas.id)}
                                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 shadow-xs transition cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Setujui
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl bg-[#F8FAFD] px-6 py-12 text-center text-slate-500">
            <FileText className="mx-auto h-8 w-8 text-slate-300 mb-2" />
            <p className="font-semibold text-sm">Belum ada surat tugas yang menunggu persetujuan Anda.</p>
            {(searchQuery.trim() || selectedUnit !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedUnit('ALL');
                }}
                className="mt-3 rounded-full bg-white border border-slate-200 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Reset Filter
              </button>
            )}
          </div>
        )}
      </div>

      {/* Confirmation Modal */}
      <ApprovalConfirmModal
        confirmApproveId={confirmApproveId}
        confirmTargetTask={confirmTargetTask ?? undefined}
        confirmTargetConflicts={confirmTargetConflicts}
        onClose={() => setConfirmApproveId(null)}
        onOpenA4={(task) => setSelectedSuratForA4(task)}
        onRejectBentrok={handleRejectBentrok}
        onApproveDirect={(id) => handleApprove(id)}
      />

      {/* Modal Tolak dengan Catatan Pimpinan */}
      <ApprovalRejectModal
        task={rejectModalTask}
        reason={rejectReason}
        onReasonChange={setRejectReason}
        onClose={() => setRejectModalTask(null)}
        onConfirm={async (task, finalReason) => {
          await handleReject(task.id, finalReason);
          setActionMsg(`Surat ${task.nomorSurat} ditolak dengan catatan.`);
          setRejectModalTask(null);
        }}
      />

      {/* Editor & Cetak Kertas A4 (Approval Mode: Edit, Simpan, ACC & Print) */}
      <CetakSuratTugasModal
        surat={selectedSuratForA4}
        isOpen={Boolean(selectedSuratForA4)}
        onClose={() => setSelectedSuratForA4(null)}
        showApprovalActions={true}
      />
    </div>
  );
};
