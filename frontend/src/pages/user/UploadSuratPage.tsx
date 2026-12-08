import { useState } from 'react';
import {
  UploadCloud,
  FileText,
  CheckCircle,
  AlertCircle,
  X,
  Calendar,
  MapPin,
} from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { usePenugasan } from '@/context/PenugasanContext';
import { toIsoDateString } from '@/utils/formatter';
import { hasLaporan, readFileAsDataUrl, validateDocumentFile } from '@/utils/penugasanHelpers';

export const UploadSuratPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { myTasks, updateTask } = usePenugasan();
  const tasks = myTasks.filter((t) => t.status === 'SURAT_TERBIT');

  const queryId = searchParams.get('id') || '';
  const pendingReportTasks = tasks.filter((t) => !hasLaporan(t));
  const reportedTasks = tasks.filter((t) => hasLaporan(t));
  const reportedCount = reportedTasks.length;

  const queryTaskIsReported = Boolean(
    queryId && reportedTasks.some((t) => t.id === queryId),
  );
  const [manualMode, setManualMode] = useState<{
    queryId: string;
    mode: 'BARU' | 'GANTI';
  } | null>(null);
  const uploadMode: 'BARU' | 'GANTI' =
    manualMode && manualMode.queryId === queryId
      ? manualMode.mode
      : queryTaskIsReported
        ? 'GANTI'
        : 'BARU';

  const selectableTasks =
    uploadMode === 'GANTI' ? reportedTasks : pendingReportTasks;

  const [manualSelection, setManualSelection] = useState<{
    queryId: string;
    value: string;
  } | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [catatan, setCatatan] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  const selectedTask =
    manualSelection && manualSelection.queryId === queryId
      ? selectableTasks.some((t) => t.id === manualSelection.value)
        ? manualSelection.value
        : ''
      : queryId && selectableTasks.some((t) => t.id === queryId)
        ? queryId
        : '';

  const activeTask = selectableTasks.find((t) => t.id === selectedTask);

  const handleSelectFile = (candidate: File | null) => {
    setErrorMsg('');
    if (!candidate) return;

    const validationError = validateDocumentFile(candidate);
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    setFile(candidate);
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleSelectFile(e.dataTransfer.files[0]);
    }
  };

  const handleUpload = async () => {
    setErrorMsg('');
    if (!file || !selectedTask) {
      setErrorMsg(
        'Silakan pilih surat tugas dan lampirkan file dokumen terlebih dahulu.',
      );
      return;
    }

    const targetTask = tasks.find((t) => t.id === selectedTask);
    if (!targetTask) {
      setErrorMsg('Surat tugas yang dipilih tidak ditemukan pada akun Anda.');
      return;
    }

    setIsUploading(true);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      await updateTask(selectedTask, {
        fileLaporanUrl: dataUrl,
        fileLaporanNama: file.name,
        catatanLaporan: catatan.trim() || undefined,
        tanggalLaporan: toIsoDateString(),
      });

      setIsSuccess(true);
      setTimeout(() => {
        navigate('/user/arsip?tab=laporan');
      }, 800);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Terjadi kesalahan saat menyimpan berkas laporan.',
      );
      setIsSuccess(false);
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1400px] space-y-6">
      <div>
        <h1 className="text-lg font-bold text-slate-900 tracking-tight">Upload Laporan Penugasan</h1>
        <p className="text-xs text-slate-400">Unggah berkas laporan pelaksanaan tugas atau bukti pendukung.</p>
      </div>

      {errorMsg && (
        <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-5 w-5 shrink-0 text-rose-600 mt-0.5" />
          <p className="flex-1">{errorMsg}</p>
        </div>
      )}

      {isSuccess && (
        <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          <CheckCircle className="h-5 w-5 shrink-0 text-emerald-600 mt-0.5" />
          <p className="flex-1">
            Berkas <strong>{file?.name}</strong> berhasil disimpan! Mengalihkan ke halaman Laporan...
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Kolom Kiri: Form Upload Utama */}
        <div className="xl:col-span-8 rounded-3xl bg-white p-6 sm:p-7 shadow-[0_6px_24px_-8px_rgba(90,129,250,0.08)] space-y-6">
          {/* Pilihan Mode: Upload Baru vs Ganti Laporan */}
          <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-[#F5F7FB] p-1.5 w-fit">
            <button
              type="button"
              onClick={() => {
                setManualMode({ queryId, mode: 'BARU' });
                setManualSelection({ queryId, value: '' });
                setFile(null);
                setErrorMsg('');
              }}
              className={`rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
                uploadMode === 'BARU'
                  ? 'bg-[#5A81FA] text-white shadow-xs'
                  : 'text-slate-600 hover:text-[#5A81FA]'
              }`}
            >
              Upload Laporan Baru ({pendingReportTasks.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setManualMode({ queryId, mode: 'GANTI' });
                setManualSelection({ queryId, value: '' });
                setFile(null);
                setErrorMsg('');
              }}
              className={`rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
                uploadMode === 'GANTI'
                  ? 'bg-[#2C3D8F] text-white shadow-xs'
                  : 'text-slate-600 hover:text-[#2C3D8F]'
              }`}
            >
              Ganti Laporan ({reportedCount})
            </button>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
              {uploadMode === 'GANTI'
                ? 'Pilih Surat yang Ingin Diganti Laporannya'
                : 'Pilih Surat Tugas (Belum Dilaporkan)'}
            </label>
            <select
              value={selectedTask}
              onChange={(e) => {
                setManualSelection({ queryId, value: e.target.value });
                setErrorMsg('');
              }}
              className="w-full rounded-2xl bg-[#F5F7FB] px-4 py-3 text-sm font-medium text-slate-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/25 transition cursor-pointer"
            >
              <option value="">
                {selectableTasks.length === 0
                  ? uploadMode === 'GANTI'
                    ? '-- Belum ada laporan yang pernah diunggah --'
                    : '-- Semua surat tugas sudah dilaporkan --'
                  : uploadMode === 'GANTI'
                    ? '-- Pilih Surat untuk Ganti Laporan --'
                    : '-- Pilih Surat Penugasan Anda --'}
              </option>
              {selectableTasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nomorSurat} - {t.perihal}
                </option>
              ))}
            </select>
            {uploadMode === 'BARU' && pendingReportTasks.length === 0 && (
              <p className="mt-2.5 text-xs text-slate-600 bg-[#F5F7FB] rounded-2xl px-3.5 py-2.5">
                Semua surat tugas Anda sudah diunggah laporannya. Untuk memperbarui berkas yang sudah diunggah, buka tab <strong>Ganti Laporan</strong> di atas.
              </p>
            )}
            {uploadMode === 'GANTI' && activeTask?.fileLaporanNama && (
              <p className="mt-2.5 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-2xl px-3.5 py-2.5">
                Berkas laporan saat ini: <strong>{activeTask.fileLaporanNama}</strong>. Mengunggah berkas baru akan menggantikan dokumen sebelumnya.
              </p>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
              Unggah File Laporan / Surat (PDF/DOCX)
            </label>
            {!file ? (
              <div
                onDragOver={handleDrag}
                onDrop={handleDrop}
                className="relative flex flex-col items-center justify-center rounded-3xl border-2 border-dashed border-slate-200 bg-[#F8FAFD] p-10 hover:border-[#5A81FA] hover:bg-[#5A81FA]/[0.03] transition cursor-pointer"
              >
                <input
                  type="file"
                  accept=".pdf,.doc,.docx"
                  onChange={(e) =>
                    handleSelectFile(e.target.files ? e.target.files[0] : null)
                  }
                  className="absolute inset-0 opacity-0 cursor-pointer"
                />
                <div className="rounded-2xl bg-[#5A81FA] p-3.5 shadow-md shadow-[#5A81FA]/25 mb-3 text-white">
                  <UploadCloud className="h-7 w-7" />
                </div>
                <p className="text-sm font-bold text-slate-800">Klik atau seret file ke area ini</p>
                <p className="text-xs text-slate-400 mt-1">Mendukung format PDF, DOC, DOCX (Maks. 10MB)</p>
              </div>
            ) : (
              <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                <div className="flex items-center gap-3">
                  <FileText className="h-6 w-6 text-emerald-600" />
                  <div>
                    <p className="text-sm font-bold text-emerald-900">{file.name}</p>
                    <p className="text-xs text-emerald-600">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setFile(null)}
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-white hover:text-slate-600 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
              Catatan Tambahan (Opsional)
            </label>
            <textarea
              rows={3}
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder="Tuliskan keterangan mengenai dokumen yang diunggah..."
              className="w-full rounded-2xl bg-[#F5F7FB] px-4 py-3 text-sm text-slate-700 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/25 transition"
            />
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={handleUpload}
              disabled={!file || !selectedTask || isUploading || isSuccess}
              className={`flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold transition ${
                file && selectedTask && !isUploading && !isSuccess
                  ? 'bg-[#5A81FA] text-white hover:bg-[#466BE0] shadow-[0_10px_24px_-8px_rgba(90,129,250,0.5)] cursor-pointer'
                  : 'bg-slate-100 text-slate-400 cursor-not-allowed'
              }`}
            >
              <CheckCircle className="h-4 w-4" />
              {isUploading || isSuccess
                ? 'Sedang Mengunggah...'
                : uploadMode === 'GANTI'
                  ? 'Simpan & Ganti Laporan'
                  : 'Simpan & Kirim Dokumen'}
            </button>
          </div>
        </div>

        {/* Kolom Kanan: Ringkasan & Pilih Cepat */}
        <div className="xl:col-span-4 space-y-5">
          {/* Kartu Deep Indigo */}
          <div className="rounded-3xl bg-[#2C3D8F] p-6 text-white shadow-[0_14px_30px_-10px_rgba(44,61,143,0.45)]">
            {activeTask ? (
              <div className="space-y-3">
                <span className="inline-flex items-center rounded-full bg-[#5A81FA] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white shadow-xs">
                  Surat Terpilih • {activeTask.unitKerja}
                </span>
                <h2 className="text-base font-bold leading-snug">{activeTask.perihal}</h2>
                <p className="font-mono text-xs font-semibold text-[#F2F5FF]">{activeTask.nomorSurat}</p>
                <div className="pt-2 space-y-1.5 text-xs text-[#F2F5FF]/90 border-t border-white/15">
                  <p className="flex items-center gap-2">
                    <Calendar className="h-3.5 w-3.5 text-[#F2F5FF] shrink-0" />
                    <span>
                      {activeTask.tanggalMulai}
                      {activeTask.tanggalSelesai && activeTask.tanggalSelesai !== activeTask.tanggalMulai
                        ? ` s/d ${activeTask.tanggalSelesai}`
                        : ''}
                    </span>
                  </p>
                  <p className="flex items-center gap-2">
                    <MapPin className="h-3.5 w-3.5 text-[#F2F5FF] shrink-0" />
                    <span className="truncate">{activeTask.lokasiPenugasan}</span>
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <span className="inline-flex items-center rounded-full bg-[#5A81FA] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white shadow-xs">
                  Ringkasan Pelaporan
                </span>
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div className="rounded-2xl bg-white/10 border border-white/15 p-3.5">
                    <p className="text-[11px] font-medium text-[#F2F5FF]">Menunggu</p>
                    <p className="text-2xl font-extrabold text-white mt-1">{pendingReportTasks.length}</p>
                  </div>
                  <div className="rounded-2xl bg-white/10 border border-white/15 p-3.5">
                    <p className="text-[11px] font-medium text-[#F2F5FF]">Dilaporkan</p>
                    <p className="text-2xl font-extrabold text-white mt-1">{reportedCount}</p>
                  </div>
                </div>
                <p className="text-xs text-[#F2F5FF]/85 leading-relaxed">
                  Pilih surat tugas pada formulir di samping untuk melihat detail dan mengunggah laporan.
                </p>
              </div>
            )}
          </div>

          {/* Kartu Amber Panduan Berkas */}
          <div className="rounded-3xl bg-gradient-to-br from-[#FB923C] to-[#F97316] p-5 text-white shadow-[0_14px_30px_-10px_rgba(249,115,22,0.45)]">
            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-100">Ketentuan Dokumen</p>
            <p className="mt-1 text-sm font-bold">PDF, DOC, atau DOCX • Maks. 10MB</p>
            <p className="mt-1 text-xs text-amber-50/90 leading-relaxed">
              Pastikan dokumen laporan sudah ditandatangani atau lengkap sebelum dikirim.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
