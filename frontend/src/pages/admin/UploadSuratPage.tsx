import { useState } from 'react';
import { UploadCloud, FileText, X, CheckCircle, AlertCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { usePenugasan } from '@/context/PenugasanContext';
import { getAdminBasePath } from '@/utils/formatter';
import { readFileAsDataUrl, validateDocumentFile } from '@/utils/penugasanHelpers';

export const UploadSuratPage = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { tasks: allTasks, updateTask } = usePenugasan();
  const tasks = allTasks.filter((t) => t.status === 'SURAT_TERBIT');
  const [dragActive, setDragActive] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [selectedTask, setSelectedTask] = useState('');
  const [catatan, setCatatan] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isUploading, setIsUploading] = useState(false);

  const handleSelectFile = async (candidate: File | null) => {
    setErrorMsg('');
    if (!candidate) return;
    const validationError = await validateDocumentFile(candidate);
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }
    setFile(candidate);
  };

  const handleSubmitUpload = async () => {
    if (!file || isUploading) return;
    if (!selectedTask) {
      setErrorMsg('Silakan pilih penugasan terkait terlebih dahulu sebelum mengunggah dokumen.');
      return;
    }
    setErrorMsg('');
    setIsUploading(true);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const note = catatan.trim();
      const selectedTaskData = tasks.find((t) => t.id === selectedTask);
      const baseDeskripsi = selectedTaskData?.deskripsi?.trim() || '';
      const nextDeskripsi = note
        ? baseDeskripsi.includes(note)
          ? baseDeskripsi
          : `${baseDeskripsi ? `${baseDeskripsi}\n\n` : ''}Catatan unggah: ${note}`
        : '';
      await updateTask(selectedTask, {
        filePerbaikanUrl: dataUrl,
        filePerbaikanNama: file.name,
        ...(nextDeskripsi ? { deskripsi: nextDeskripsi } : {}),
      });
      alert(`Dokumen "${file.name}" berhasil disimpan dan diunggah ke sistem!`);
      navigate(`${getAdminBasePath(user?.role)}/tugas`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membaca dokumen.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      void handleSelectFile(e.dataTransfer.files[0]);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.preventDefault();
    if (e.target.files && e.target.files[0]) {
      void handleSelectFile(e.target.files[0]);
    }
  };

  return (
    <div className="space-y-6 max-w-[1400px] mx-auto">
      <div>
        <h1 className="text-lg font-bold text-slate-900 tracking-tight">Upload Surat Tugas</h1>
        <p className="text-xs text-slate-400">Unggah dokumen fisik surat tugas yang telah disetujui dan ditandatangani.</p>
      </div>

      {errorMsg && (
        <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-5 w-5 shrink-0 text-rose-600 mt-0.5" />
          <p className="flex-1">{errorMsg}</p>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          <div className="rounded-3xl bg-white p-6 shadow-[0_6px_24px_-8px_rgba(90,129,250,0.08)]">
            <h2 className="text-base font-bold text-slate-900 mb-4">Informasi Surat</h2>

            <div className="space-y-5">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">Pilih Penugasan Terkait</label>
                <select
                  value={selectedTask}
                  onChange={(e) => setSelectedTask(e.target.value)}
                  className="w-full rounded-2xl bg-[#F5F7FB] px-4 py-3 text-sm text-slate-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/25 transition-colors cursor-pointer"
                >
                  <option value="">-- Pilih Penugasan (Sudah Disetujui) --</option>
                  {tasks.length === 0 ? (
                    <option value="" disabled>Belum ada penugasan yang disetujui</option>
                  ) : (
                    tasks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nomorSurat || t.id} - {t.perihal}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">Catatan Tambahan (Opsional)</label>
                <textarea
                  rows={3}
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  className="w-full rounded-2xl bg-[#F5F7FB] px-4 py-3 text-sm text-slate-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/25 transition-colors"
                  placeholder="Tambahkan catatan atau deskripsi jika diperlukan..."
                ></textarea>
              </div>
            </div>
          </div>

          <div className="rounded-3xl bg-white p-6 shadow-[0_6px_24px_-8px_rgba(90,129,250,0.08)]">
            <h2 className="text-base font-bold text-slate-900 mb-4">Upload Dokumen</h2>

            {!file ? (
              <div
                className={`relative flex flex-col items-center justify-center rounded-3xl border-2 border-dashed p-12 transition-all duration-200 ease-in-out ${
                  dragActive ? 'border-[#5A81FA] bg-[#5A81FA]/5 scale-[1.01]' : 'border-slate-200 bg-[#F8FAFD] hover:border-[#5A81FA]'
                }`}
                onDragEnter={handleDrag}
                onDragLeave={handleDrag}
                onDragOver={handleDrag}
                onDrop={handleDrop}
              >
                <input
                  type="file"
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                  onChange={handleChange}
                  accept=".pdf,.doc,.docx"
                />
                <div className={`rounded-2xl bg-[#5A81FA] p-4 shadow-md shadow-[#5A81FA]/25 mb-4 text-white transition-transform duration-200 ${dragActive ? 'scale-110' : ''}`}>
                  <UploadCloud className="h-8 w-8" />
                </div>
                <p className="text-sm font-bold text-slate-800">Klik atau seret file ke area ini</p>
                <p className="mt-1 text-xs text-slate-400">Format yang didukung: PDF, DOC, DOCX (Max. 3 MB)</p>
              </div>
            ) : (
              <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 p-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
                <div className="flex items-center gap-4">
                  <div className="rounded-full bg-white p-2.5 shadow-sm">
                    <FileText className="h-6 w-6 text-emerald-600" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-emerald-900">{file.name}</p>
                    <p className="text-xs font-medium text-emerald-600">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <CheckCircle className="h-5 w-5 text-emerald-600" />
                  <button
                    type="button"
                    onClick={() => setFile(null)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-white hover:text-slate-700 hover:shadow-sm transition cursor-pointer"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-1">
          <div className="rounded-3xl bg-[#2C3D8F] p-6 text-white shadow-[0_14px_30px_-10px_rgba(44,61,143,0.45)] sticky top-6 space-y-6">
            <h2 className="text-base font-bold">Ringkasan Aksi</h2>

            <ul className="space-y-4 text-xs text-indigo-100">
              <li className="flex items-start gap-3">
                <div className={`mt-1 h-2 w-2 rounded-full flex-shrink-0 transition-colors ${file ? 'bg-emerald-400' : 'bg-white/30'}`} />
                <span>Dokumen surat tugas wajib dilampirkan (Format PDF atau Word).</span>
              </li>
              <li className="flex items-start gap-3">
                <div className={`mt-1 h-2 w-2 rounded-full flex-shrink-0 ${selectedTask ? 'bg-amber-300' : 'bg-white/30'}`} />
                <span>Pastikan Anda memilih nomor penugasan yang sesuai dari daftar.</span>
              </li>
              <li className="flex items-start gap-3">
                <div className="mt-1 h-2 w-2 rounded-full flex-shrink-0 bg-white/30" />
                <span>Setelah berhasil diunggah, status tugas akan otomatis berubah menjadi &quot;Surat Terbit&quot;.</span>
              </li>
            </ul>

            <button
              type="button"
              disabled={!file || !selectedTask || isUploading}
              onClick={handleSubmitUpload}
              className={`w-full rounded-2xl px-4 py-3.5 text-xs font-bold transition-all duration-200 flex items-center justify-center gap-2 ${
                file && selectedTask && !isUploading
                  ? 'bg-[#F97316] text-white hover:bg-amber-400 shadow-lg cursor-pointer'
                  : 'bg-white/10 text-white/40 cursor-not-allowed'
              }`}
            >
              <UploadCloud className="h-4 w-4" />
              {isUploading ? 'Mengunggah...' : 'Simpan & Unggah Dokumen'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
