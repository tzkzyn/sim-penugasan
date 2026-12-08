import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { usePokja } from '@/hooks/usePokja';
import { PegawaiAvatar } from '@/components/ui/PegawaiAvatar';
import { A4WordEditorCanvas } from '@/components/ui/A4WordEditorCanvas';
import { CetakSuratTugasModal } from '@/components/ui/CetakSuratTugasModal';
import {
  extractSignaturesFromHtml,
  type A4DocumentData,
} from '@/utils/suratHtmlHelpers';
import { formatLocalTimestamp, getAdminBasePath } from '@/utils/formatter';
import type {
  AjuanSuratTugas,
  KategoriTemplateSurat,
  Pegawai,
  StatusSuratTugas,
  UnitKerjaType,
  WorkflowStep,
} from '@/types';
import {
  buildUnitKerjaOptions,
  DEFAULT_JAM_MULAI,
  DEFAULT_JAM_SELESAI,
  detectScheduleConflicts,
  downloadFileUrl,
  getAssignablePegawaiList,
  getPegawaiDinasStats,
  getTaskDecisionTimeInfo,
  isSafeFileUrl,
  readFileAsDataUrl,
  resolveKategoriTemplate,
  validateDocumentFile,
} from '@/utils/penugasanHelpers';
import {
  Save,
  Trash2,
  Calendar,
  MapPin,
  Users,
  CheckCircle2,
  AlertTriangle,
  Upload,
  Download,
  Send,
  Clock,
  Eye,
  FileText,
  XCircle,
} from 'lucide-react';

interface AdminEditTugasFormProps {
  currentTask: AjuanSuratTugas;
  allTasks: AjuanSuratTugas[];
  pegawaiList: Pegawai[];
  onSaveTask: (id: string, updatedData: Partial<AjuanSuratTugas>) => Promise<void>;
  onDeleteTask: (id: string) => Promise<void>;
}

export const AdminEditTugasForm = ({
  currentTask,
  allTasks,
  pegawaiList,
  onSaveTask,
  onDeleteTask,
}: AdminEditTugasFormProps) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const tugasListPath = `${getAdminBasePath(user?.role)}/tugas/monitoring`;
  const tugasProsesPath = `${tugasListPath}?status=PROSES`;

  const canDecideApproval =
    user?.role?.trim().toUpperCase() === 'APPROVAL' ||
    user?.role?.trim().toUpperCase() === 'SUPER_ADMIN';
  const isSindeExternal =
    !currentTask.dokumenDraftText &&
    (Boolean(currentTask.isExternalSinde) ||
      currentTask.nomorSurat.startsWith('MON-ST/'));
  const sindeFileUrl = isSafeFileUrl(currentTask.filePerbaikanUrl)
    ? currentTask.filePerbaikanUrl
    : isSafeFileUrl(currentTask.fileDraftUrl)
      ? currentTask.fileDraftUrl
      : undefined;
  const sindeFileName =
    currentTask.filePerbaikanNama ||
    currentTask.fileDraftNama ||
    'Surat_Tugas_SINDE.pdf';
  const { pokjas } = usePokja();
  const unitOptions = useMemo(
    () => buildUnitKerjaOptions(pokjas, [currentTask.unitKerja]),
    [pokjas, currentTask.unitKerja],
  );
  const assignablePegawaiList = useMemo(
    () => getAssignablePegawaiList(pegawaiList),
    [pegawaiList],
  );

  const initialPegawaiIds = currentTask.pegawaiDitugaskan
    .map((p) => {
      const found = assignablePegawaiList.find(
        (item) => item.id === p.id || (p.nip && item.nip === p.nip) || item.nama === p.nama,
      );
      return found ? found.id : '';
    })
    .filter(Boolean);

  const [formData, setFormData] = useState({
    nomorSurat: currentTask.nomorSurat,
    perihal: currentTask.perihal,
    unitKerja: currentTask.unitKerja as UnitKerjaType,
    kategoriTemplate: (currentTask.kategoriTemplate ??
      resolveKategoriTemplate(currentTask.pegawaiDitugaskan.length)) as KategoriTemplateSurat,
    status: currentTask.status as StatusSuratTugas,
    tanggalMulai: currentTask.tanggalMulai,
    tanggalSelesai: currentTask.tanggalSelesai,
    jamMulai: currentTask.jamMulai || DEFAULT_JAM_MULAI,
    jamSelesai: currentTask.jamSelesai || DEFAULT_JAM_SELESAI,
    lokasiPenugasan: currentTask.lokasiPenugasan,
    lokasiSpesifik: currentTask.lokasiSpesifik || '',
    deskripsi: currentTask.deskripsi || '',
    dokumenDraftText: currentTask.dokumenDraftText || '',
    pegawaiIds: initialPegawaiIds,
    filePerbaikan: null as File | null,
  });

  const [errorMsg, setErrorMsg] = useState('');
  const [savedNotice, setSavedNotice] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const canvasEditorRef = useRef<HTMLDivElement>(null);

  const previewSuratData = useMemo<AjuanSuratTugas>(() => {
    const selectedPegawai = pegawaiList.filter((p) => formData.pegawaiIds.includes(p.id));
    return {
      ...currentTask,
      nomorSurat: formData.nomorSurat.trim() || currentTask.nomorSurat,
      perihal: formData.perihal,
      unitKerja: formData.unitKerja,
      kategoriTemplate: formData.kategoriTemplate,
      status: formData.status,
      tanggalMulai: formData.tanggalMulai,
      tanggalSelesai: formData.tanggalSelesai,
      jamMulai: formData.jamMulai || DEFAULT_JAM_MULAI,
      jamSelesai: formData.jamSelesai || DEFAULT_JAM_SELESAI,
      lokasiPenugasan: formData.lokasiPenugasan,
      lokasiSpesifik: formData.lokasiSpesifik,
      deskripsi: formData.deskripsi,
      dokumenDraftText: formData.dokumenDraftText,
      pegawaiDitugaskan: selectedPegawai.length > 0 ? selectedPegawai : currentTask.pegawaiDitugaskan,
    };
  }, [currentTask, formData, pegawaiList]);

  const a4CanvasData = useMemo<A4DocumentData>(() => {
    const extracted = extractSignaturesFromHtml(currentTask.dokumenDraftText);
    return {
      id: previewSuratData.id,
      nomorSurat: previewSuratData.nomorSurat,
      perihal: previewSuratData.perihal,
      unitKerja: previewSuratData.unitKerja,
      kategoriTemplate: previewSuratData.kategoriTemplate,
      tanggalMulai: previewSuratData.tanggalMulai,
      tanggalSelesai: previewSuratData.tanggalSelesai,
      jamMulai: previewSuratData.jamMulai,
      jamSelesai: previewSuratData.jamSelesai,
      lokasiPenugasan: previewSuratData.lokasiPenugasan,
      lokasiSpesifik: previewSuratData.lokasiSpesifik,
      deskripsi: previewSuratData.deskripsi,
      dasarSuratDari: previewSuratData.dasarSuratDari,
      dasarSuratNomor: previewSuratData.dasarSuratNomor,
      dasarSuratTanggal: previewSuratData.dasarSuratTanggal,
      sumberBiaya: previewSuratData.sumberBiaya,
      namaKepala: previewSuratData.namaKepala || 'Baharudin',
      pengaju: previewSuratData.pengaju,
      pegawaiDitugaskan: previewSuratData.pegawaiDitugaskan,
      ttdDigitalPng: previewSuratData.ttdDigitalPng,
      ttdSignerName: previewSuratData.ttdSignerName,
      ttdSignedAt: previewSuratData.ttdSignedAt,
      ttdUserPng: previewSuratData.ttdUserPng ?? extracted.userPng,
      ttdUserSignerName: previewSuratData.ttdUserSignerName,
      ttdUserSignedAt: previewSuratData.ttdUserSignedAt ?? extracted.userSignedAt,
      ttdApprovalPng: previewSuratData.ttdApprovalPng ?? extracted.approvalPng,
      ttdApprovalSignerName: previewSuratData.ttdApprovalSignerName,
      ttdApprovalSignedAt: previewSuratData.ttdApprovalSignedAt ?? extracted.approvalSignedAt,
    };
  }, [currentTask.dokumenDraftText, previewSuratData]);

  const assignedPegawai = useMemo(
    () => assignablePegawaiList.filter((p) => formData.pegawaiIds.includes(p.id)),
    [assignablePegawaiList, formData.pegawaiIds],
  );

  const scheduleConflicts = useMemo(
    () =>
      detectScheduleConflicts(
        {
          id: currentTask.id,
          tanggalMulai: formData.tanggalMulai,
          tanggalSelesai: formData.tanggalSelesai || formData.tanggalMulai,
          jamMulai: formData.jamMulai,
          jamSelesai: formData.jamSelesai,
          pegawaiDitugaskan: assignedPegawai,
        },
        allTasks,
      ),
    [
      currentTask.id,
      formData.tanggalMulai,
      formData.tanggalSelesai,
      formData.jamMulai,
      formData.jamSelesai,
      assignedPegawai,
      allTasks,
    ],
  );

  const handlePegawaiToggle = (id: string) => {
    setErrorMsg('');
    setFormData((prev) => {
      const exists = prev.pegawaiIds.includes(id);
      if (exists && prev.pegawaiIds.length === 1) {
        setErrorMsg('Minimal harus ada 1 pegawai yang ditugaskan.');
        return prev;
      }
      const nextIds = exists
        ? prev.pegawaiIds.filter((pId) => pId !== id)
        : [...prev.pegawaiIds, id];
      return {
        ...prev,
        pegawaiIds: nextIds,
        kategoriTemplate: resolveKategoriTemplate(nextIds.length),
      };
    });
  };

  const handleSave = async (e: React.FormEvent, resendToQueue = false) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg('');
    setSavedNotice('');

    if (assignedPegawai.length === 0) {
      setErrorMsg('Minimal harus ada 1 pegawai yang ditugaskan.');
      return;
    }

    if (formData.tanggalSelesai < formData.tanggalMulai) {
      setErrorMsg('Tanggal selesai tidak boleh lebih awal dari tanggal mulai.');
      return;
    }

    if (assignedPegawai.length === 0) {
      setErrorMsg(
        'Pilih minimal satu pegawai untuk ditugaskan (Super Admin dan Approval terkunci dari penugasan).',
      );
      return;
    }

    const nextStatus: StatusSuratTugas = resendToQueue ? 'PERSETUJUAN_PIMPINAN' : formData.status;
    if (nextStatus !== 'DRAFT' && nextStatus !== 'DITOLAK' && scheduleConflicts.length > 0) {
      const names = Array.from(new Set(scheduleConflicts.map((c) => c.pegawai.nama))).join(', ');
      setErrorMsg(
        `Tidak dapat menyimpan karena bentrok tanggal & jam pada: ${names}. Silakan ganti personil yang ditugaskan.`,
      );
      return;
    }

    let uploadedUrl = currentTask.filePerbaikanUrl;
    let uploadedName = currentTask.filePerbaikanNama;
    if (formData.filePerbaikan) {
      const validation = validateDocumentFile(formData.filePerbaikan);
      if (validation) {
        setErrorMsg(validation);
        return;
      }
      try {
        uploadedUrl = await readFileAsDataUrl(formData.filePerbaikan);
        uploadedName = formData.filePerbaikan.name;
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Gagal membaca file perbaikan.');
        return;
      }
    }

    const updatedWorkflow: WorkflowStep[] = resendToQueue
      ? [
          ...(currentTask.workflow || [])
            .filter((w) => w.stage !== 'SURAT_TERBIT')
            .map((w) =>
              w.status === 'IN_PROGRESS'
                ? { ...w, status: 'COMPLETED' as const, tanggal: w.tanggal || formatLocalTimestamp() }
                : w,
            ),
          {
            stage: 'DRAFT',
            label: 'Revisi & Kirim Ulang Surat Tugas',
            actor: user?.nama || 'Admin',
            tanggal: formatLocalTimestamp(),
            status: 'COMPLETED',
            catatan: `Surat diperbarui (Nomor: ${formData.nomorSurat}) dan dikirim ulang untuk persetujuan.`,
          },
          {
            stage: 'PERSETUJUAN_PIMPINAN',
            label: 'Persetujuan Pimpinan',
            actor: 'Pimpinan',
            status: 'IN_PROGRESS',
            catatan: 'Menunggu peninjauan ulang pimpinan.',
          },
          {
            stage: 'SURAT_TERBIT',
            label: 'Penerbitan Surat Resmi',
            actor: 'Tata Usaha',
            status: 'PENDING',
          },
        ]
      : currentTask.workflow;

    setIsSubmitting(true);
    try {
      await onSaveTask(currentTask.id, {
        nomorSurat: formData.nomorSurat.trim() || currentTask.nomorSurat,
        perihal: formData.perihal,
        unitKerja: formData.unitKerja,
        kategoriTemplate: formData.kategoriTemplate,
        status: nextStatus,
        tanggalMulai: formData.tanggalMulai,
        tanggalSelesai: formData.tanggalSelesai,
        jamMulai: formData.jamMulai || DEFAULT_JAM_MULAI,
        jamSelesai: formData.jamSelesai || DEFAULT_JAM_SELESAI,
        lokasiPenugasan: formData.lokasiPenugasan,
        lokasiSpesifik: formData.lokasiSpesifik,
        deskripsi: formData.deskripsi,
        dokumenDraftText: isSindeExternal ? undefined : formData.dokumenDraftText,
        pegawaiDitugaskan: assignedPegawai,
        filePerbaikanUrl: uploadedUrl,
        filePerbaikanNama: uploadedName,
        alasanPenolakan: resendToQueue ? '' : currentTask.alasanPenolakan,
        workflow: updatedWorkflow,
      });

      setSavedNotice(
        resendToQueue
          ? 'Perubahan surat & file perbaikan disimpan dan dikirim kembali ke antrian persetujuan!'
          : 'Perubahan data surat tugas berhasil disimpan! Mengalihkan ke Status Ajuan...',
      );
      setTimeout(() => {
        navigate(resendToQueue ? tugasProsesPath : tugasListPath);
      }, 1000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan perubahan surat tugas.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (isSubmitting) return;
    if (
      confirm(
        `Apakah Anda yakin ingin menghapus surat tugas "${formData.nomorSurat}"? Tindakan ini tidak dapat dibatalkan.`,
      )
    ) {
      setIsSubmitting(true);
      try {
        await onDeleteTask(currentTask.id);
        navigate(tugasListPath);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus surat tugas.');
      } finally {
        setIsSubmitting(false);
      }
    }
  };

  const decisionTime = getTaskDecisionTimeInfo(currentTask);

  return (
    <>
      {currentTask.status === 'DITOLAK' && (
        <div className="flex items-start gap-3.5 rounded-3xl bg-rose-50/90 border border-rose-200/80 p-5 text-rose-900 shadow-xs">
          <div className="w-9 h-9 rounded-2xl bg-rose-100 flex items-center justify-center shrink-0 mt-0.5">
            <XCircle className="h-5 w-5 text-rose-600" />
          </div>
          <div className="space-y-1 min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-rose-700">
                Alasan Penolakan dari Verifikator
              </p>
              {decisionTime && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700">
                  <Clock className="h-3 w-3" /> {decisionTime.label}: {decisionTime.formatted}
                </span>
              )}
            </div>
            <p className="text-sm font-medium text-rose-900 leading-relaxed">
              {currentTask.alasanPenolakan?.trim()
                ? currentTask.alasanPenolakan
                : 'Surat tugas dikembalikan oleh verifikator. Silakan periksa kembali data, isi surat, atau lampiran perbaikan sebelum mengirim ulang.'}
            </p>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-rose-800">
          <AlertTriangle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
          <span className="text-sm font-semibold">{errorMsg}</span>
        </div>
      )}

      {savedNotice && (
        <div className="flex items-center gap-3 rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-emerald-800 animate-in fade-in">
          <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
          <span className="text-sm font-semibold">{savedNotice}</span>
        </div>
      )}

      <form
        onSubmit={(e) => handleSave(e, false)}
        className="bg-white rounded-3xl p-6 sm:p-8 shadow-[0_6px_24px_-8px_rgba(90,129,250,0.08)] space-y-8"
      >
        {/* Top Toolbar: Pratinjau Surat Sebelumnya & Hapus */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-slate-100">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setIsPreviewOpen(true)}
              className="inline-flex items-center gap-2 rounded-2xl bg-[#F2F5FF] px-4 py-2.5 text-xs font-bold text-[#2C3D8F] hover:bg-[#CDDEFF]/70 transition cursor-pointer"
            >
              <Eye className="h-4 w-4 text-[#5A81FA]" />
              {isSindeExternal ? 'Lihat Info / Berkas SINDE' : 'Lihat Surat Sebelumnya (A4)'}
            </button>
            {currentTask.fileDraftUrl && (
              <button
                type="button"
                onClick={() =>
                  downloadFileUrl(
                    currentTask.fileDraftUrl,
                    currentTask.fileDraftNama || `${formData.nomorSurat}-draft.pdf`,
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-2xl bg-[#F5F7FB] px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-200/70 transition cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 text-[#5A81FA]" />
                Unduh Draft: {currentTask.fileDraftNama || 'Draft Awal'}
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleDelete}
            className="inline-flex items-center gap-1.5 rounded-2xl bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-600 hover:bg-rose-100 transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <Trash2 className="h-4 w-4" /> Hapus Surat Tugas
          </button>
        </div>

        {/* Section 1: Informasi Utama Surat */}
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-[#5A81FA]" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Informasi Utama Surat Tugas
            </h2>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            {!isSindeExternal && (
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Nomor Surat (Bisa Diubah)
                </label>
                <input
                  type="text"
                  required
                  value={formData.nomorSurat}
                  onChange={(e) => setFormData({ ...formData, nomorSurat: e.target.value })}
                  className="w-full rounded-2xl bg-[#F5F7FB] px-4 py-2.5 font-mono text-sm font-semibold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/25 transition"
                />
              </div>
            )}

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Kategori Template SPT
              </label>
              <select
                value={formData.kategoriTemplate}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    kategoriTemplate: e.target.value as KategoriTemplateSurat,
                  })
                }
                className="w-full rounded-2xl bg-[#F5F7FB] px-4 py-2.5 text-sm font-semibold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/25 transition cursor-pointer"
              >
                <option value="INDIVIDU">Individu (1 Orang)</option>
                <option value="BERDUA">Berdua (2 Orang)</option>
                <option value="KELOMPOK">Kelompok (Tim)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Status Surat Tugas
              </label>
              <select
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value as StatusSuratTugas })}
                className="w-full rounded-2xl bg-[#F5F7FB] px-4 py-2.5 text-sm font-semibold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/25 transition cursor-pointer"
              >
                <option value="VERIFIKASI_SUBBAGIAN">VERIFIKASI SUBBAGIAN</option>
                <option value="PERSETUJUAN_PIMPINAN">PERSETUJUAN PIMPINAN</option>
                {(canDecideApproval || currentTask.status === 'SURAT_TERBIT') && (
                  <option value="SURAT_TERBIT">SURAT TERBIT (Aktif)</option>
                )}
                {(canDecideApproval || currentTask.status === 'DITOLAK') && (
                  <option value="DITOLAK">DITOLAK</option>
                )}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Unit Kerja
              </label>
              <select
                value={formData.unitKerja}
                onChange={(e) => setFormData({ ...formData, unitKerja: e.target.value as UnitKerjaType })}
                className="w-full rounded-2xl bg-[#F5F7FB] px-4 py-2.5 text-sm font-semibold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/25 transition cursor-pointer"
              >
                {unitOptions.map((unit) => (
                  <option key={unit.kode} value={unit.kode}>
                    {unit.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Perihal Penugasan
              </label>
              <input
                type="text"
                required
                value={formData.perihal}
                onChange={(e) => setFormData({ ...formData, perihal: e.target.value })}
                className="w-full rounded-2xl bg-[#F5F7FB] px-4 py-2.5 text-sm font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/25 transition"
              />
            </div>
          </div>
        </div>

        {/* Section 2: Jadwal, Lokasi & Deskripsi */}
        <div className="space-y-4 pt-6 border-t border-slate-100">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-[#5A81FA]" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Jadwal, Lokasi &amp; Ruang Lingkup
            </h2>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 md:col-span-2">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5 text-[#5A81FA]" /> Tgl Mulai
                </label>
                <input
                  type="date"
                  required
                  value={formData.tanggalMulai}
                  onChange={(e) => {
                    const nextStart = e.target.value;
                    setFormData((prev) => ({
                      ...prev,
                      tanggalMulai: nextStart,
                      tanggalSelesai:
                        nextStart && prev.tanggalSelesai && nextStart > prev.tanggalSelesai
                          ? nextStart
                          : prev.tanggalSelesai,
                    }));
                  }}
                  className="w-full rounded-2xl bg-[#F5F7FB] px-3.5 py-2.5 text-sm font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/25 transition"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5 text-[#5A81FA]" /> Tgl Selesai
                </label>
                <input
                  type="date"
                  required
                  min={formData.tanggalMulai}
                  value={formData.tanggalSelesai}
                  onChange={(e) => setFormData({ ...formData, tanggalSelesai: e.target.value })}
                  className="w-full rounded-2xl bg-[#F5F7FB] px-3.5 py-2.5 text-sm font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/25 transition"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-[#5A81FA]" /> Jam Mulai
                </label>
                <input
                  type="time"
                  required
                  value={formData.jamMulai}
                  onChange={(e) => setFormData({ ...formData, jamMulai: e.target.value })}
                  className="w-full rounded-2xl bg-[#F5F7FB] px-3.5 py-2.5 text-sm font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/25 transition"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-[#5A81FA]" /> Jam Selesai
                </label>
                <input
                  type="time"
                  required
                  value={formData.jamSelesai}
                  onChange={(e) => setFormData({ ...formData, jamSelesai: e.target.value })}
                  className="w-full rounded-2xl bg-[#F5F7FB] px-3.5 py-2.5 text-sm font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/25 transition"
                />
              </div>
            </div>

            {scheduleConflicts.length > 0 && (
              <div className="md:col-span-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 space-y-1.5 text-xs text-rose-800">
                <p className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
                  Bentrok Tanggal &amp; Jam Terdeteksi — Harus Ganti Orangnya
                </p>
                <ul className="list-disc list-inside space-y-0.5 text-[11px]">
                  {scheduleConflicts.map((c, idx) => (
                    <li key={`${c.pegawai.id}-${c.conflictingTask.id}-${idx}`}>
                      <strong>{c.pegawai.nama}</strong> bentrok dengan{' '}
                      <span className="font-mono font-bold">{c.conflictingTask.nomorSurat}</span> ({c.overlapStartDate} s/d {c.overlapEndDate}, {c.conflictTimeRange})
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-rose-500" /> Lokasi Penugasan (Kota/Kabupaten)
              </label>
              <input
                type="text"
                required
                value={formData.lokasiPenugasan}
                onChange={(e) => setFormData({ ...formData, lokasiPenugasan: e.target.value })}
                className="w-full rounded-2xl bg-[#F5F7FB] px-4 py-2.5 text-sm font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/25 transition"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Lokasi Spesifik / Instansi Tujuan
              </label>
              <input
                type="text"
                value={formData.lokasiSpesifik}
                onChange={(e) => setFormData({ ...formData, lokasiSpesifik: e.target.value })}
                placeholder="Contoh: Gedung Disdikbud Prov. Jawa Barat"
                className="w-full rounded-2xl bg-[#F5F7FB] px-4 py-2.5 text-sm font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/25 transition"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Deskripsi / Ruang Lingkup Penugasan
              </label>
              <textarea
                rows={3}
                value={formData.deskripsi}
                onChange={(e) => setFormData({ ...formData, deskripsi: e.target.value })}
                className="w-full rounded-2xl bg-[#F5F7FB] p-4 text-sm font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/25 transition"
              />
            </div>
          </div>
        </div>

        {/* Section 3: Isi Naskah Surat & Upload File Perbaikan */}
        <div className="space-y-4 pt-6 border-t border-slate-100">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-[#5A81FA]" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                {isSindeExternal
                  ? 'Berkas Surat dari SINDE'
                  : 'Isi Naskah Surat & Berkas Perbaikan'}
              </h2>
            </div>
            {!isSindeExternal && (
              <button
                type="button"
                onClick={() => setIsPreviewOpen(true)}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5A81FA] hover:text-[#2C3D8F] transition cursor-pointer"
              >
                <Eye className="h-3.5 w-3.5" /> Pratinjau Hasil Edit (A4)
              </button>
            )}
          </div>

          {isSindeExternal ? (
            <div className="rounded-2xl border border-slate-200/80 bg-[#F8FAFD] p-5 space-y-4">
              {sindeFileUrl ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold text-slate-800">
                        Berkas Surat Terunggah: {sindeFileName}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Surat tugas ini diterbitkan oleh pihak SINDE.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => downloadFileUrl(sindeFileUrl, sindeFileName)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#5A81FA] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#466BE0] transition cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" /> Unduh Berkas SINDE
                    </button>
                  </div>
                  {sindeFileUrl.startsWith('data:application/pdf') && (
                    <div className="rounded-xl overflow-hidden border border-slate-200 bg-white">
                      <iframe
                        src={sindeFileUrl}
                        title={sindeFileName}
                        className="w-full h-[520px]"
                      />
                    </div>
                  )}
                </>
              ) : (
                <p className="text-xs font-semibold text-slate-600">
                  Surat tugas ini diterbitkan oleh SINDE (tidak ada berkas surat yang diunggah).
                </p>
              )}
            </div>
          ) : (
            <div>
              <p className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                Tinjau &amp; Edit Langsung Naskah Surat Tugas Sebelumnya (Editor Visual A4)
              </p>
              <div className="rounded-2xl border border-slate-200/80 overflow-hidden bg-[#F5F7FB]">
                <A4WordEditorCanvas
                  key={currentTask.id}
                  data={a4CanvasData}
                  initialHtml={currentTask.dokumenDraftText}
                  onChangeHtml={(html) => setFormData((prev) => ({ ...prev, dokumenDraftText: html }))}
                  autoSyncFromData={false}
                  maxHeightClass="max-h-[540px]"
                  showSyncButton={true}
                  editorRef={canvasEditorRef}
                  signerDefaultName={currentTask.pengaju?.nama || user?.nama}
                  defaultSignatureRole="user"
                  embedded={true}
                />
              </div>
            </div>
          )}

          <div className="rounded-2xl bg-[#F2F5FF] border border-[#CDDEFF] p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold uppercase tracking-wider text-[#2C3D8F] flex items-center gap-1.5">
                <Upload className="h-4 w-4 text-[#5A81FA]" />
                {isSindeExternal
                  ? 'Upload / Ganti Berkas Surat dari SINDE (PDF / Word)'
                  : 'Upload File Perbaikan (Jika Diedit di Microsoft Word / PDF)'}
              </label>
              {currentTask.filePerbaikanUrl && (
                <button
                  type="button"
                  onClick={() =>
                    downloadFileUrl(
                      currentTask.filePerbaikanUrl,
                      currentTask.filePerbaikanNama || `${formData.nomorSurat}.docx`,
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-1.5 text-xs font-bold text-[#2C3D8F] shadow-xs hover:bg-[#CDDEFF]/50 transition cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 text-[#5A81FA]" /> Unduh: {currentTask.filePerbaikanNama || 'File Perbaikan'}
                </button>
              )}
            </div>
            <input
              type="file"
              accept=".pdf,.doc,.docx"
              onChange={(e) =>
                setFormData({
                  ...formData,
                  filePerbaikan: e.target.files?.[0] || null,
                })
              }
              className="w-full rounded-2xl bg-white px-3.5 py-2.5 text-xs text-slate-700 file:mr-3 file:rounded-full file:border-0 file:bg-[#F2F5FF] file:px-3.5 file:py-1.5 file:text-xs file:font-bold file:text-[#2C3D8F] hover:file:bg-[#CDDEFF] cursor-pointer"
            />
            {formData.filePerbaikan && (
              <p className="text-xs font-semibold text-emerald-700">
                File baru siap diunggah: {formData.filePerbaikan.name}
              </p>
            )}
          </div>
        </div>

        {/* Section 4: Personil Pegawai */}
        <div className="space-y-3 pt-6 border-t border-slate-100">
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Users className="h-4 w-4 text-[#5A81FA]" />
            Personil Pegawai Ditugaskan ({formData.pegawaiIds.length} Dipilih)
          </label>
          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 max-h-64 overflow-y-auto p-3 bg-[#F5F7FB] rounded-2xl">
            {assignablePegawaiList.map((p) => {
              const isSelected = formData.pegawaiIds.includes(p.id);
              const pStats = getPegawaiDinasStats(
                p,
                allTasks,
                formData.tanggalMulai || undefined,
                currentTask.id,
              );
              const pConflicts = detectScheduleConflicts(
                {
                  id: currentTask.id,
                  tanggalMulai: formData.tanggalMulai,
                  tanggalSelesai: formData.tanggalSelesai || formData.tanggalMulai,
                  jamMulai: formData.jamMulai,
                  jamSelesai: formData.jamSelesai,
                  pegawaiDitugaskan: [p],
                },
                allTasks,
              );
              const hasConflict = pConflicts.length > 0;
              return (
                <div
                  key={p.id}
                  onClick={() => handlePegawaiToggle(p.id)}
                  className={`flex items-center gap-3 p-3 rounded-2xl cursor-pointer transition select-none ${
                    hasConflict
                      ? 'bg-rose-50 ring-1 ring-rose-300 text-rose-900'
                      : isSelected
                        ? 'bg-[#F2F5FF] ring-1.5 ring-[#5A81FA] text-[#2C3D8F] shadow-xs'
                        : 'bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <PegawaiAvatar
                    nama={p.nama}
                    src={p.fotoAvatar}
                    className="h-8 w-8"
                    textClassName="text-[11px]"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold truncate">{p.nama}</p>
                    <p className="text-[10px] text-slate-500 truncate">{p.unitKerja} • {p.jabatan}</p>
                    <p className="text-[10px] font-semibold text-[#5A81FA]">
                      Dinas: {pStats.totalDinas}x (Mgg: {pStats.dinasMingguIni}x • Bln: {pStats.dinasBulanIni}x)
                    </p>
                    {hasConflict && (
                      <p className="text-[10px] font-bold text-rose-700 truncate">
                        Bentrok: {pConflicts[0].conflictingTask.nomorSurat}
                      </p>
                    )}
                  </div>
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => {}}
                    className="h-4 w-4 rounded border-slate-300 text-[#5A81FA] focus:ring-[#5A81FA]"
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom Action Bar */}
        <div className="flex flex-wrap items-center justify-end gap-3 pt-5 border-t border-slate-100">
          <button
            type="button"
            onClick={() => navigate(tugasListPath)}
            className="rounded-2xl bg-[#F5F7FB] px-5 py-2.5 text-xs sm:text-sm font-bold text-slate-600 hover:bg-slate-200/70 transition cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex items-center gap-2 rounded-2xl bg-[#2C3D8F] px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-xs hover:bg-[#1f2d6e] transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <Save className="h-4 w-4" /> {isSubmitting ? 'Menyimpan...' : 'Simpan Perubahan'}
          </button>
          {currentTask.status !== 'SURAT_TERBIT' && (
            <button
              type="button"
              disabled={isSubmitting}
              onClick={(e) => handleSave(e, true)}
              className="inline-flex items-center gap-2 rounded-2xl bg-[#5A81FA] px-6 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm hover:bg-[#466BE0] transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <Send className="h-4 w-4" /> Simpan &amp; Kirim Kembali
            </button>
          )}
        </div>
      </form>

      <CetakSuratTugasModal
        isOpen={isPreviewOpen}
        surat={previewSuratData}
        onClose={() => setIsPreviewOpen(false)}
      />
    </>
  );
};

