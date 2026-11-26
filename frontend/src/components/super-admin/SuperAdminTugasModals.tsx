import type { AjuanSuratTugas } from '@/types';
import {
  AjuanStatusBadge as SuperAdminStatusBadge,
  PegawaiDitugaskanModal as SuperAdminPegawaiModal,
} from '@/components/user/UserAjuanModals';
import { UserWorkflowTab as SuperAdminWorkflowTab } from '@/components/user/UserWorkflowTab';
import {
  CheckCircle2,
  Clock,
  Eye,
  FileCheck,
  Printer,
  X,
} from 'lucide-react';

export {
  SuperAdminPegawaiModal,
  SuperAdminStatusBadge,
  SuperAdminWorkflowTab,
};

interface SuperAdminWorkflowDetailModalProps {
  ajuan: AjuanSuratTugas | null;
  isOpen: boolean;
  hasLaporan: boolean;
  onClose: () => void;
  onDownloadLaporan: (ajuan: AjuanSuratTugas) => void;
  onOpenPrint: (ajuan: AjuanSuratTugas) => void;
}

export function SuperAdminWorkflowDetailModal({
  ajuan,
  isOpen,
  hasLaporan,
  onClose,
  onDownloadLaporan,
  onOpenPrint,
}: SuperAdminWorkflowDetailModalProps) {
  if (!isOpen || !ajuan) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-5 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <h3 className="font-bold text-lg text-slate-800 flex items-center gap-2">
            <FileCheck className="w-5 h-5 text-blue-600" />
            Alur Draft &amp; Track Record Persetujuan
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="bg-blue-50/70 p-4 rounded-xl border border-blue-200 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs font-bold text-blue-700">{ajuan.nomorSurat}</span>
            <SuperAdminStatusBadge status={ajuan.status} />
          </div>
          <h4 className="font-bold text-slate-900 text-sm">{ajuan.perihal}</h4>
          <p className="text-xs text-slate-600">{ajuan.deskripsi}</p>
        </div>

        <div className="space-y-4">
          <h4 className="font-bold text-sm text-slate-800">Riwayat Tahapan Persetujuan:</h4>
          <div className="space-y-3">
            {ajuan.workflow.map((w, idx) => (
              <div key={idx} className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50/50">
                {w.status === 'COMPLETED' ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 mt-0.5 shrink-0" />
                ) : w.status === 'IN_PROGRESS' ? (
                  <Clock className="w-5 h-5 text-blue-600 mt-0.5 shrink-0 animate-pulse" />
                ) : (
                  <div className="w-5 h-5 rounded-full border-2 border-slate-300 mt-0.5 shrink-0" />
                )}
                <div className="w-full space-y-1">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                    <span>{w.label}</span>
                    <span className="text-slate-400 font-normal">{w.tanggal || 'Menunggu'}</span>
                  </div>
                  <p className="text-xs text-slate-600">Aktor: {w.actor}</p>
                  {w.catatan && <p className="text-xs text-slate-500 bg-white p-2 rounded border border-slate-200">{w.catatan}</p>}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Berkas Laporan Pelaksanaan Tugas
          </p>
          {hasLaporan ? (
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                  <CheckCircle2 className="w-3 h-3" /> Berkas Lengkap
                </span>
                <p className="text-xs font-semibold text-slate-800 truncate pt-1">
                  {ajuan.fileLaporanNama || 'Dokumen Laporan Tugas'}
                </p>
                {ajuan.tanggalLaporan && (
                  <p className="text-[11px] text-slate-500">
                    Diunggah: {ajuan.tanggalLaporan}
                  </p>
                )}
                {ajuan.catatanLaporan && (
                  <p className="text-xs text-slate-600 italic">
                    &quot;{ajuan.catatanLaporan}&quot;
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => onDownloadLaporan(ajuan)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition cursor-pointer shrink-0"
              >
                <Eye className="w-3.5 h-3.5" /> Lihat &amp; Unduh Laporan
              </button>
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              Belum ada berkas laporan pelaksanaan yang diunggah pegawai.
            </p>
          )}
        </div>

        <div className="pt-2 flex justify-between items-center">
          <button
            type="button"
            onClick={() => onOpenPrint(ajuan)}
            className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer shadow-md"
          >
            <Printer className="w-4 h-4" /> Cetak Surat Tugas Resmi
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
