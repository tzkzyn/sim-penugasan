import React, { useRef, useState } from 'react';
import type {
  AjuanSuratTugas,
  WorkflowStep,
} from '@/types';
import { usePenugasan } from '@/context/PenugasanContext';
import { useAuth } from '@/hooks/useAuth';
import { A4WordEditorCanvas } from '@/components/ui/A4WordEditorCanvas';
import { formatLocalTimestamp } from '@/utils/formatter';
import {
  downloadFileUrl,
  isSafeFileUrl,
  readFileAsDataUrl,
  validateDocumentFile,
} from '@/utils/penugasanHelpers';
import {
  enforceSignatureIntegrityHtml,
  extractSignaturesFromHtml,
  type A4DocumentData,
  type SignatureRole,
} from '@/utils/suratHtmlHelpers';
import {
  X,
  FileDown,
  Save,
  CheckCircle2,
  FileText,
  Upload,
  Send,
} from 'lucide-react';

export { A4WordEditorCanvas };
export type { A4DocumentData, SignatureRole };

interface CetakSuratTugasModalProps {
  surat: AjuanSuratTugas | null;
  isOpen: boolean;
  onClose: () => void;
  showApprovalActions?: boolean;
}

interface CetakSuratTugasModalContentProps {
  currentSurat: AjuanSuratTugas;
  onClose: () => void;
  showApprovalActions: boolean;
}

const CetakSuratTugasModalContent: React.FC<CetakSuratTugasModalContentProps> = ({
  currentSurat,
  onClose,
  showApprovalActions,
}) => {
  const { updateTask } = usePenugasan();
  const { user } = useAuth();
  const canvasEditorRef = useRef<HTMLDivElement>(null);
  const uploadPerbaikanInputRef = useRef<HTMLInputElement>(null);
  const [draftHtml, setDraftHtml] = useState(() => currentSurat.dokumenDraftText || '');
  const [editedNomorSurat, setEditedNomorSurat] = useState(() => currentSurat.nomorSurat);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'warning'; text: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const canEditSurat = ['SUPER_ADMIN', 'ADMIN', 'APPROVAL'].includes(
    (user?.role || '').toUpperCase(),
  );

  const isSindeExternal =
    !currentSurat.dokumenDraftText &&
    (Boolean(currentSurat.isExternalSinde) ||
      currentSurat.nomorSurat.startsWith('MON-ST/'));

  const externalFileUrl = isSafeFileUrl(currentSurat.fileDraftUrl)
    ? currentSurat.fileDraftUrl
    : isSafeFileUrl(currentSurat.filePerbaikanUrl)
      ? currentSurat.filePerbaikanUrl
      : undefined;
  const externalFileName =
    currentSurat.fileDraftNama ||
    currentSurat.filePerbaikanNama ||
    `${currentSurat.nomorSurat || 'Surat_Tugas_SINDE'}.pdf`;

  const modalAllowedRole: SignatureRole =
    showApprovalActions || user?.role?.toUpperCase() === 'APPROVAL' ? 'approval' : 'user';

  const modalExtracted = extractSignaturesFromHtml(currentSurat.dokumenDraftText);
  const authoritativeData: A4DocumentData = {
    id: currentSurat.id,
    nomorSurat: editedNomorSurat || currentSurat.nomorSurat,
    perihal: currentSurat.perihal,
    unitKerja: currentSurat.unitKerja,
    kategoriTemplate: currentSurat.kategoriTemplate,
    tanggalMulai: currentSurat.tanggalMulai,
    tanggalSelesai: currentSurat.tanggalSelesai,
    jamMulai: currentSurat.jamMulai,
    jamSelesai: currentSurat.jamSelesai,
    lokasiPenugasan: currentSurat.lokasiPenugasan,
    lokasiSpesifik: currentSurat.lokasiSpesifik,
    deskripsi: currentSurat.deskripsi,
    dasarSuratDari: currentSurat.dasarSuratDari,
    dasarSuratNomor: currentSurat.dasarSuratNomor,
    dasarSuratTanggal: currentSurat.dasarSuratTanggal,
    sumberBiaya: currentSurat.sumberBiaya,
    namaKepala: currentSurat.namaKepala || 'Baharudin',
    pengaju: currentSurat.pengaju,
    pegawaiDitugaskan: currentSurat.pegawaiDitugaskan,
    ttdDigitalPng: currentSurat.ttdDigitalPng,
    ttdSignerName: currentSurat.ttdSignerName,
    ttdSignedAt: currentSurat.ttdSignedAt,
    ttdUserPng: currentSurat.ttdUserPng ?? modalExtracted.userPng,
    ttdUserSignerName: currentSurat.ttdUserSignerName,
    ttdUserSignedAt: currentSurat.ttdUserSignedAt ?? modalExtracted.userSignedAt,
    ttdApprovalPng: currentSurat.ttdApprovalPng ?? modalExtracted.approvalPng,
    ttdApprovalSignerName: currentSurat.ttdApprovalSignerName,
    ttdApprovalSignedAt: currentSurat.ttdApprovalSignedAt ?? modalExtracted.approvalSignedAt,
  };

  const getLatestHtml = (): string => {
    const raw = canvasEditorRef.current ? canvasEditorRef.current.innerHTML : draftHtml;
    return enforceSignatureIntegrityHtml(raw, authoritativeData, modalAllowedRole);
  };

  const handleNomorSuratChange = (nextNomor: string) => {
    setEditedNomorSurat(nextNomor);
    const nomorEl = canvasEditorRef.current?.querySelector('#a4-doc-nomor-surat');
    if (nomorEl) {
      nomorEl.textContent = `Nomor: ${nextNomor}`;
    }
  };

  const handleUploadPerbaikan = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    e.target.value = '';
    if (!selectedFile || isSubmitting) return;

    const validationError = await validateDocumentFile(selectedFile);
    if (validationError) {
      setFeedback({ type: 'warning', text: validationError });
      return;
    }

    setIsSubmitting(true);
    try {
      const dataUrl = await readFileAsDataUrl(selectedFile);
      await updateTask(currentSurat.id, {
        filePerbaikanUrl: dataUrl,
        filePerbaikanNama: selectedFile.name,
      });
      setFeedback({
        type: 'success',
        text: `File perbaikan "${selectedFile.name}" berhasil diunggah dan tersimpan ke database!`,
      });
    } catch (err) {
      setFeedback({
        type: 'warning',
        text: err instanceof Error ? err.message : 'Gagal membaca file perbaikan.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveChanges = async () => {
    if (isSubmitting) return;
    const cleanHtml = getLatestHtml();
    const finalNomor = editedNomorSurat.trim() || currentSurat.nomorSurat;
    setIsSubmitting(true);
    try {
      await updateTask(currentSurat.id, {
        nomorSurat: finalNomor,
        dokumenDraftText: cleanHtml,
      });
      setFeedback({
        type: 'success',
        text: 'Perubahan nomor surat & naskah pada kertas A4 berhasil disimpan ke sistem!',
      });
    } catch (err) {
      setFeedback({
        type: 'warning',
        text: err instanceof Error ? err.message : 'Gagal menyimpan perubahan surat ke server.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveAndResend = async () => {
    if (isSubmitting) return;
    const cleanHtml = getLatestHtml();
    const finalNomor = editedNomorSurat.trim() || currentSurat.nomorSurat;
    const timestamp = formatLocalTimestamp();
    const nextWorkflow: WorkflowStep[] = [
      ...(currentSurat.workflow || []),
      {
        stage: 'DRAFT',
        label: 'Revisi & Kirim Ulang Surat Tugas',
        actor: user?.nama || currentSurat.pengaju?.nama || 'Pegawai',
        tanggal: timestamp,
        status: 'COMPLETED',
        catatan: `Surat diperbarui (Nomor: ${finalNomor}) dan dikirim ulang untuk persetujuan.`,
      },
      {
        stage: 'PERSETUJUAN_PIMPINAN',
        label: 'Persetujuan Pimpinan',
        actor: 'Pimpinan',
        status: 'IN_PROGRESS',
        catatan: 'Menunggu peninjauan ulang pimpinan.',
      },
    ];

    setIsSubmitting(true);
    try {
      await updateTask(currentSurat.id, {
        nomorSurat: finalNomor,
        dokumenDraftText: cleanHtml,
        alasanPenolakan: '',
        status: 'PERSETUJUAN_PIMPINAN',
        workflow: nextWorkflow,
      });
      setFeedback({
        type: 'success',
        text: `Surat Tugas (${finalNomor}) berhasil disimpan dan dikirim kembali ke antrian persetujuan!`,
      });
    } catch (err) {
      setFeedback({
        type: 'warning',
        text: err instanceof Error ? err.message : 'Gagal mengirim ulang surat ke server.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveAndApprove = async () => {
    if (isSubmitting) return;
    const cleanHtml = getLatestHtml();
    const finalNomor = editedNomorSurat.trim() || currentSurat.nomorSurat;

    const updatedWorkflow: WorkflowStep[] = (currentSurat.workflow || []).map((w) => ({
      ...w,
      status: 'COMPLETED',
      tanggal: w.tanggal || formatLocalTimestamp(),
    }));

    setIsSubmitting(true);
    try {
      await updateTask(currentSurat.id, {
        nomorSurat: finalNomor,
        dokumenDraftText: cleanHtml,
        status: 'SURAT_TERBIT',
        workflow: updatedWorkflow,
      });
      setFeedback({
        type: 'success',
        text: 'Naskah kertas A4 disimpan & Surat Tugas resmi disetujui (SURAT TERBIT)! Siap dicetak.',
      });
    } catch (err) {
      setFeedback({
        type: 'warning',
        text: err instanceof Error ? err.message : 'Persetujuan surat tugas ditolak oleh server.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4 backdrop-blur-xs print:static print:bg-white print:p-0 print:block">
      <div className="relative flex flex-col w-full max-w-5xl max-h-[92vh] bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden print:max-h-none print:m-0 print:border-none print:shadow-none print:rounded-none print:overflow-visible">
        {/* Modal Top Bar */}
        <div className="no-print shrink-0 flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b border-slate-100 bg-white print:hidden">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#ECF2FF] text-[#5D87FF] flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm">
                {isSindeExternal
                  ? 'Informasi Surat Tugas (SINDE)'
                  : 'Editor & Cetak Surat Perintah Tugas'}
              </h3>
              <p className="text-xs text-slate-500">
                {!isSindeExternal && (
                  <>
                    Nomor: <span className="font-mono font-semibold text-slate-700">{currentSurat.nomorSurat}</span> &bull;{' '}
                  </>
                )}
                Status:{' '}
                <span className="font-semibold text-[#5D87FF]">{currentSurat.status.replace(/_/g, ' ')}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isSindeExternal && canEditSurat && (
              <>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleSaveChanges}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <Save className="w-3.5 h-3.5" /> Simpan Perubahan
                </button>

                {currentSurat.status !== 'SURAT_TERBIT' && (
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={handleSaveAndResend}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#5D87FF] hover:bg-[#4A75F2] text-white rounded-lg text-xs font-semibold shadow-xs transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    <Send className="w-3.5 h-3.5" /> Simpan &amp; Kirim Kembali
                  </button>
                )}
              </>
            )}

            {!isSindeExternal && canEditSurat && showApprovalActions && currentSurat.status !== 'SURAT_TERBIT' && (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleSaveAndApprove}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-xs transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> Setujui &amp; Terbitkan SPT
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition cursor-pointer"
              title="Tutup"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Modal Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto print:overflow-visible">
        {isSindeExternal ? (
          <div className="p-6 sm:p-8 space-y-5 bg-slate-50/50">
            <div className="rounded-2xl border border-blue-200 bg-white p-6 space-y-4 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#5D87FF] flex items-center justify-center shrink-0">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-sm sm:text-base font-extrabold text-slate-900">
                      Surat Diterbitkan oleh SINDE
                    </h4>
                    <p className="text-xs text-slate-500 mt-1">
                      {externalFileUrl
                        ? 'Surat tugas ini diterbitkan melalui aplikasi SINDE. Anda dapat melihat atau mengunduh berkas surat yang telah diunggah.'
                        : 'Suratnya diterbitkan oleh SINDE (tidak dibuat melalui sistem ini dan berkas surat belum dilampirkan).'}
                    </p>
                  </div>
                </div>

                {externalFileUrl && (
                  <button
                    type="button"
                    onClick={() => downloadFileUrl(externalFileUrl, externalFileName)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#5D87FF] px-4 py-2 text-xs font-bold text-white hover:bg-[#4A75F2] transition shrink-0 cursor-pointer"
                  >
                    <FileDown className="w-4 h-4" />
                    <span>Unduh Berkas Surat</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 text-xs">
                <div>
                  <span className="text-slate-400 font-semibold block">Kegiatan / Perihal</span>
                  <span className="font-bold text-slate-800">{currentSurat.perihal}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold block">Tanggal Penugasan</span>
                  <span className="font-semibold text-slate-800">
                    {currentSurat.tanggalMulai}
                    {currentSurat.tanggalSelesai &&
                    currentSurat.tanggalSelesai !== currentSurat.tanggalMulai
                      ? ` s/d ${currentSurat.tanggalSelesai}`
                      : ''}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold block">Tempat</span>
                  <span className="font-semibold text-slate-800">
                    {currentSurat.lokasiPenugasan}
                    {currentSurat.lokasiSpesifik &&
                    currentSurat.lokasiSpesifik !== currentSurat.lokasiPenugasan
                      ? ` (${currentSurat.lokasiSpesifik})`
                      : ''}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold block">Pembiayaan</span>
                  <span className="font-semibold text-slate-800">
                    {currentSurat.sumberBiaya || '-'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold block">Pegawai Ditugaskan</span>
                  <span className="font-semibold text-slate-800">
                    {(currentSurat.pegawaiDitugaskan || []).map((p) => p.nama).join(', ') || '-'}
                  </span>
                </div>
              </div>

              {externalFileUrl && externalFileUrl.startsWith('data:application/pdf') && (
                <div className="rounded-xl overflow-hidden border border-slate-200 bg-white">
                  <iframe
                    src={externalFileUrl}
                    title={externalFileName}
                    className="w-full h-[60vh]"
                  />
                </div>
              )}
            </div>
          </div>
        ) : (
        <>
        {/* Bilah Ubah Nomor Surat & Upload File Perbaikan (Word/PDF) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 px-5 py-2 border-b border-slate-100 bg-slate-50/70 print:hidden">
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="modal-edit-nomor-surat" className="text-xs font-semibold text-slate-600">
              Nomor Surat:
            </label>
            {canEditSurat ? (
              <input
                id="modal-edit-nomor-surat"
                type="text"
                value={editedNomorSurat}
                onChange={(e) => handleNomorSuratChange(e.target.value)}
                placeholder="Contoh: 094/125/DISKOMINFO/2026"
                className="w-60 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs font-semibold text-slate-800 focus:border-[#5D87FF] focus:outline-none focus:ring-2 focus:ring-[#5D87FF]/15"
              />
            ) : (
              <span className="font-mono text-xs font-semibold text-slate-800">
                {currentSurat.nomorSurat || '-'}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canEditSurat && (
              <>
                <input
                  ref={uploadPerbaikanInputRef}
                  type="file"
                  accept=".pdf,.doc,.docx"
                  onChange={handleUploadPerbaikan}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => uploadPerbaikanInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#5D87FF]/25 bg-[#ECF2FF] px-3 py-1.5 text-xs font-semibold text-[#5D87FF] hover:bg-blue-100 transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {currentSurat.filePerbaikanUrl ? 'Ganti File Perbaikan (Word/PDF)' : 'Upload File Perbaikan (Word/PDF)'}
                </button>
              </>
            )}
            {currentSurat.filePerbaikanUrl && (
              <button
                type="button"
                onClick={() =>
                  downloadFileUrl(
                    currentSurat.filePerbaikanUrl,
                    currentSurat.filePerbaikanNama || 'Perbaikan_Surat_Tugas.docx',
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100 transition cursor-pointer"
              >
                <FileDown className="w-3.5 h-3.5" />
                {currentSurat.filePerbaikanNama || 'Unduh Perbaikan'}
              </button>
            )}
          </div>
        </div>

        {/* Feedback Banner */}
        {feedback && (
          <div
            className={`no-print flex items-center justify-between border-b px-5 py-2 text-xs font-semibold print:hidden ${
              feedback.type === 'warning'
                ? 'bg-amber-50 border-amber-200 text-amber-800'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            <span className="flex items-center gap-1.5">
              <CheckCircle2
                className={`w-4 h-4 ${
                  feedback.type === 'warning' ? 'text-amber-600' : 'text-emerald-600'
                }`}
              />
              {feedback.text}
            </span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className={`${
                feedback.type === 'warning'
                  ? 'text-amber-600 hover:text-amber-800'
                  : 'text-emerald-600 hover:text-emerald-800'
              } cursor-pointer`}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Interactive A4 Word Document Canvas */}
        <A4WordEditorCanvas
          key={currentSurat.id}
          data={authoritativeData}
          initialHtml={currentSurat.dokumenDraftText}
          onChangeHtml={setDraftHtml}
          autoSyncFromData={false}
          maxHeightClass="max-h-none"
          showSyncButton={canEditSurat}
          readOnly={!canEditSurat}
          editorRef={canvasEditorRef}
          signerDefaultName={currentSurat.pengaju?.nama || user?.nama}
          defaultSignatureRole={modalAllowedRole}
          embedded={true}
        />
        </>
        )}
        </div>
      </div>
    </div>
  );
};

export const CetakSuratTugasModal: React.FC<CetakSuratTugasModalProps> = ({
  surat,
  isOpen,
  onClose,
  showApprovalActions = false,
}) => {
  const { tasks } = usePenugasan();
  const currentSurat = surat ? tasks.find((t) => t.id === surat.id) || surat : null;

  if (!isOpen || !currentSurat) return null;

  return (
    <CetakSuratTugasModalContent
      key={currentSurat.id}
      currentSurat={currentSurat}
      onClose={onClose}
      showApprovalActions={showApprovalActions}
    />
  );
};
