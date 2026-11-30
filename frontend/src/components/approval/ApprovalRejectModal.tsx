import { X, XCircle } from 'lucide-react';
import type { AjuanSuratTugas } from '@/types';

interface ApprovalRejectModalProps {
  task: AjuanSuratTugas | null;
  reason: string;
  onReasonChange: (value: string) => void;
  onClose: () => void;
  onConfirm: (task: AjuanSuratTugas, finalReason: string) => Promise<void>;
}

export const ApprovalRejectModal = ({
  task,
  reason,
  onReasonChange,
  onClose,
  onConfirm,
}: ApprovalRejectModalProps) => {
  if (!task) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <h3 className="font-bold text-base text-slate-800 flex items-center gap-2">
            <XCircle className="w-5 h-5 text-rose-600" />
            Tolak Pengajuan Surat Tugas
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-xs text-slate-600">
          Surat <span className="font-mono font-bold text-slate-800">{task.nomorSurat}</span> akan dikembalikan dengan status <strong>Ditolak</strong>. Berikan catatan perbaikan agar pengaju / Admin dapat menindaklanjuti:
        </p>
        <textarea
          rows={3}
          value={reason}
          onChange={(e) => onReasonChange(e.target.value)}
          placeholder="Contoh: Jadwal atau lokasi penugasan perlu disesuaikan..."
          className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-200"
        />
        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={async () => {
              const finalReason =
                reason.trim() || 'Ditolak oleh Pimpinan, mohon periksa kembali ajuan surat.';
              await onConfirm(task, finalReason);
            }}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
          >
            Konfirmasi Tolak
          </button>
        </div>
      </div>
    </div>
  );
};

