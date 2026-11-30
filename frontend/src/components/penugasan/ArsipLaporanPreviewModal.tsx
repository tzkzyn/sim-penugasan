import { Download, FileText, X } from 'lucide-react';
import type { AjuanSuratTugas } from '@/types';
import { downloadFileUrl, isSafeFileUrl } from '@/utils/penugasanHelpers';
import { DocxPreviewViewer } from '@/components/ui/DocxPreviewViewer';

const isImagePreview = (url?: string, name?: string) => {
  if (!isSafeFileUrl(url)) return false;
  const lowerUrl = url.toLowerCase();
  const lowerName = (name || '').toLowerCase();
  return (
    lowerUrl.startsWith('data:image/') ||
    /\.(png|jpe?g|webp|gif)(\?|$)/i.test(lowerUrl) ||
    /\.(png|jpe?g|webp|gif)(\?|$)/i.test(lowerName)
  );
};

const isPdfPreview = (url?: string, name?: string) => {
  if (!isSafeFileUrl(url)) return false;
  const lowerUrl = url.toLowerCase();
  const lowerName = (name || '').toLowerCase();
  return (
    lowerUrl.startsWith('data:application/pdf') ||
    /\.pdf(\?|$)/i.test(lowerUrl) ||
    /\.pdf(\?|$)/i.test(lowerName)
  );
};

const isDocxPreview = (url?: string, name?: string) => {
  if (!isSafeFileUrl(url)) return false;
  const lowerUrl = url.toLowerCase();
  const lowerName = (name || '').toLowerCase();
  return (
    lowerUrl.includes('wordprocessingml.document') ||
    /\.docx(\?|$)/i.test(lowerUrl) ||
    /\.docx(\?|$)/i.test(lowerName)
  );
};

const normalizeInlinePdfUrl = (fileUrl: string) => {
  if (!isSafeFileUrl(fileUrl)) return '';
  if (fileUrl.startsWith('data:') && !fileUrl.startsWith('data:application/pdf')) {
    return fileUrl.replace(/^data:[^;]*;/i, 'data:application/pdf;');
  }
  return fileUrl;
};

interface ArsipLaporanPreviewModalProps {
  laporan: AjuanSuratTugas | null;
  onClose: () => void;
}

export const ArsipLaporanPreviewModal = ({
  laporan,
  onClose,
}: ArsipLaporanPreviewModalProps) => {
  if (!laporan) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4">
      <div className="w-full max-w-3xl rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-6 py-4">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900 truncate">
              Pratinjau Laporan Hasil Tugas
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              {laporan.nomorSurat} • {laporan.perihal}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer shrink-0"
            aria-label="Tutup pratinjau"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4 flex-1">
          {laporan.catatanLaporan && (
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-3.5 text-xs text-slate-700">
              <span className="font-semibold text-slate-900 block mb-1">Catatan Laporan:</span>
              <p className="whitespace-pre-wrap">{laporan.catatanLaporan}</p>
            </div>
          )}

          {laporan.fileLaporanUrl ? (
            isImagePreview(laporan.fileLaporanUrl, laporan.fileLaporanNama) ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex justify-center">
                <img
                  src={laporan.fileLaporanUrl}
                  alt={laporan.fileLaporanNama || 'Pratinjau Laporan'}
                  className="max-h-[60vh] rounded-lg object-contain"
                />
              </div>
            ) : isPdfPreview(laporan.fileLaporanUrl, laporan.fileLaporanNama) ? (
              <iframe
                src={normalizeInlinePdfUrl(laporan.fileLaporanUrl)}
                title={laporan.fileLaporanNama || 'Pratinjau Laporan PDF'}
                className="w-full h-[60vh] rounded-xl border border-slate-200 bg-slate-50"
              />
            ) : isDocxPreview(laporan.fileLaporanUrl, laporan.fileLaporanNama) ? (
              <DocxPreviewViewer
                fileUrl={laporan.fileLaporanUrl}
                fileName={laporan.fileLaporanNama}
              />
            ) : (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-8 text-center space-y-2">
                <FileText className="mx-auto h-10 w-10 text-[#5D87FF]" />
                <p className="text-sm font-semibold text-slate-800">
                  {laporan.fileLaporanNama || 'Berkas Laporan'}
                </p>
                <p className="text-xs text-slate-500">
                  Format berkas ini tidak mendukung pratinjau langsung di browser. Klik <strong>Unduh Laporan</strong> untuk membukanya.
                </p>
              </div>
            )
          ) : (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-8 text-center space-y-1.5">
              <FileText className="mx-auto h-9 w-9 text-slate-300" />
              <p className="text-sm font-semibold text-slate-700">Tidak ada lampiran berkas</p>
              <p className="text-xs text-slate-400">
                Laporan tercatat pada {laporan.tanggalLaporan || '-'}, tanpa file lampiran.
              </p>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-6 py-3.5 bg-slate-50/70">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Tutup
          </button>
          {isSafeFileUrl(laporan.fileLaporanUrl) && (
            <button
              type="button"
              onClick={() =>
                downloadFileUrl(
                  laporan.fileLaporanUrl!,
                  laporan.fileLaporanNama ||
                    `Laporan_${laporan.nomorSurat.replace(/[^a-zA-Z0-9._-]/g, '_')}.pdf`,
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#5D87FF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4A75F2] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Unduh Laporan
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

