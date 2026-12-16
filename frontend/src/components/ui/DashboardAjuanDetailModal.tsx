import type { AjuanSuratTugas } from '@/types';
import { ExternalLink, FileCheck, FileText, X } from 'lucide-react';

const SAFE_FILE_URL_RE =
  /^(?:https?:\/\/|blob:|\/(?!\/)|data:(?:image\/(?:png|jpeg|jpg|webp|gif)|application\/(?:pdf|msword|vnd\.openxmlformats-officedocument\.[a-z0-9.-]+|octet-stream));base64,)/i;

const isSafeFileUrl = (url?: string): boolean => {
  if (!url) return false;
  return SAFE_FILE_URL_RE.test(url.trim());
};

interface DashboardAjuanDetailModalProps {
  ajuan: AjuanSuratTugas | null;
  isOpen: boolean;
  onClose: () => void;
  formatLokasiDisplay: (lokasi: string) => string;
}

export function DashboardAjuanDetailModal({
  ajuan,
  isOpen,
  onClose,
  formatLokasiDisplay,
}: DashboardAjuanDetailModalProps) {
  if (!isOpen || !ajuan) return null;

  const jamText =
    ajuan.jamMulai && ajuan.jamSelesai
      ? `${ajuan.jamMulai} – ${ajuan.jamSelesai} WIB`
      : ajuan.jamMulai
        ? `${ajuan.jamMulai} WIB`
        : null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-2xl w-full p-6 space-y-5 shadow-[0_20px_50px_-12px_rgba(90,129,250,0.25)] max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <h3 className="font-bold text-lg text-slate-900 flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#5A81FA] text-white">
              <FileCheck className="w-4 h-4" />
            </span>
            Detail Penugasan
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-[#F5F7FB] text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="bg-[#F5F7FB] p-4 rounded-2xl space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            {ajuan.isExternalSinde ? (
              <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                Surat diterbitkan oleh SINDE
              </span>
            ) : (
              <span className="font-mono text-xs font-bold text-[#5A81FA]">
                {ajuan.nomorSurat || '-'}
              </span>
            )}
            <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#5A81FA]">
              {ajuan.unitKerja}
            </span>
          </div>
          <h4 className="font-bold text-slate-900 text-sm">{ajuan.perihal}</h4>
          {ajuan.deskripsi && (
            <p className="text-xs text-slate-600 leading-relaxed">{ajuan.deskripsi}</p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div className="rounded-2xl p-4 bg-[#F5F7FB]">
            <div className="text-[11px] font-semibold uppercase text-slate-400 mb-1.5">
              Tanggal Penugasan
            </div>
            <div className="text-sm font-semibold text-slate-800">
              {ajuan.tanggalMulai} s/d {ajuan.tanggalSelesai}
            </div>
            {jamText && (
              <div className="text-xs text-slate-500 mt-1">{jamText}</div>
            )}
          </div>

          <div className="rounded-2xl p-4 bg-[#F5F7FB]">
            <div className="text-[11px] font-semibold uppercase text-slate-400 mb-1.5">
              Lokasi Penugasan
            </div>
            <div className="text-sm font-semibold text-slate-800">
              {formatLokasiDisplay(ajuan.lokasiPenugasan)}
            </div>
            {ajuan.lokasiSpesifik && (
              <div className="text-xs text-slate-500 mt-1">{ajuan.lokasiSpesifik}</div>
            )}
          </div>

          <div className="rounded-2xl p-4 bg-[#F5F7FB]">
            <div className="text-[11px] font-semibold uppercase text-slate-400 mb-1.5">
              Pembiayaan
            </div>
            <div className="text-sm font-semibold text-slate-800">
              {ajuan.sumberBiaya || '-'}
            </div>
          </div>

          <div className="rounded-2xl p-4 bg-[#F5F7FB]">
            <div className="text-[11px] font-semibold uppercase text-slate-400 mb-1.5">
              Jenis Penugasan
            </div>
            <div className="text-sm font-semibold text-slate-800">
              {ajuan.kategoriTemplate ||
                (ajuan.pegawaiDitugaskan.length === 1
                  ? 'INDIVIDU'
                  : ajuan.pegawaiDitugaskan.length === 2
                    ? 'BERDUA'
                    : 'KELOMPOK')}{' '}
              ({ajuan.pegawaiDitugaskan.length} Pegawai)
            </div>
          </div>
        </div>

        <div className="rounded-2xl p-4 bg-[#F5F7FB]">
          <div className="text-[11px] font-semibold uppercase text-slate-400 mb-3">
            Pegawai Ditugaskan
          </div>
          <div className="space-y-2">
            {ajuan.pegawaiDitugaskan.map((p) => (
              <div
                key={p.id}
                className="rounded-xl bg-white p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1 shadow-[0_2px_8px_-4px_rgba(90,129,250,0.08)]"
              >
                <div>
                  <div className="text-sm font-semibold text-slate-800">{p.nama}</div>
                  <div className="text-xs text-slate-500">
                    {p.jabatan}
                    {p.nip ? ` • NIP. ${p.nip}` : ''}
                  </div>
                </div>
                {p.unitKerja && (
                  <span className="self-start sm:self-center rounded-full bg-[#F5F7FB] px-2.5 py-0.5 text-[11px] font-semibold text-[#5A81FA]">
                    {p.unitKerja}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        {ajuan.fileDraftUrl && isSafeFileUrl(ajuan.fileDraftUrl) && (
          <div className="rounded-2xl p-4 bg-[#F5F7FB] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-[#5A81FA] shrink-0">
                <FileText className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-semibold uppercase text-slate-400">
                  Berkas Surat Tugas
                </div>
                <div className="text-xs font-semibold text-slate-800 truncate">
                  {ajuan.fileDraftNama || 'Berkas Surat Tugas'}
                </div>
              </div>
            </div>
            <a
              href={ajuan.fileDraftUrl}
              target="_blank"
              rel="noopener noreferrer"
              download={ajuan.fileDraftNama || undefined}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-[#5A81FA] hover:bg-blue-50 transition-colors shrink-0"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Buka Berkas
            </a>
          </div>
        )}

        <div className="pt-2 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 bg-[#5A81FA] hover:bg-[#466BE0] text-white text-xs font-bold rounded-2xl shadow-sm shadow-[#5A81FA]/25 transition-colors cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}

