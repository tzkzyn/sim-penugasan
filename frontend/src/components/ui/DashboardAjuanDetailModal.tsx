import type { AjuanSuratTugas } from '@/types';
import { TaskLaunchModalMetaCard } from '@/components/ui/TaskLaunchTimestampInfo';
import { AlertTriangle, CheckCircle2, FileCheck, X, XCircle } from 'lucide-react';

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

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-2xl w-full p-6 space-y-5 shadow-[0_20px_50px_-12px_rgba(90,129,250,0.25)] max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <h3 className="font-bold text-lg text-slate-900 flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#5A81FA] text-white">
              <FileCheck className="w-4 h-4" />
            </span>
            Detail Ajuan Surat Tugas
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
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs font-bold text-[#5A81FA]">{ajuan.nomorSurat}</span>
            <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#5A81FA]">{ajuan.unitKerja}</span>
          </div>
          <h4 className="font-bold text-slate-900 text-sm">{ajuan.perihal}</h4>
          <p className="text-xs text-slate-600">{ajuan.deskripsi}</p>
        </div>

        {ajuan.status === 'DITOLAK' && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-rose-700">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Alasan Penolakan</span>
            </div>
            <p className="text-xs text-rose-700 leading-relaxed">
              {ajuan.alasanPenolakan || 'Tidak ada catatan alasan penolakan.'}
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div className="rounded-2xl p-4 bg-[#F5F7FB]">
            <div className="text-[11px] font-semibold uppercase text-slate-400 mb-1.5">Tanggal Penugasan</div>
            <div className="text-sm font-semibold text-slate-800">{ajuan.tanggalMulai} s/d {ajuan.tanggalSelesai}</div>
          </div>
          <div className="rounded-2xl p-4 bg-[#F5F7FB]">
            <div className="text-[11px] font-semibold uppercase text-slate-400 mb-1.5">Lokasi</div>
            <div className="text-sm font-semibold text-slate-800">{formatLokasiDisplay(ajuan.lokasiPenugasan)}</div>
          </div>
          <TaskLaunchModalMetaCard task={ajuan} />
        </div>

        <div className="space-y-4">
          <div className="rounded-2xl p-4 bg-[#F5F7FB]">
            <div className="text-[11px] font-semibold uppercase text-slate-400 mb-3">Pegawai Ditugaskan</div>
            <div className="space-y-2">
              {ajuan.pegawaiDitugaskan.map((p) => (
                <div key={p.id} className="rounded-xl bg-white p-3 text-sm font-medium text-slate-800 shadow-[0_2px_8px_-4px_rgba(90,129,250,0.08)]">
                  {p.nama} • {p.jabatan}
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl p-4 bg-[#F5F7FB]">
            <div className="text-[11px] font-semibold uppercase text-slate-400 mb-3">Riwayat Workflow</div>
            <div className="space-y-3">
              {ajuan.workflow.map((w, idx) => (
                <div key={idx} className="flex items-start gap-3 p-3.5 rounded-2xl bg-white shadow-[0_2px_8px_-4px_rgba(90,129,250,0.08)]">
                  {w.status === 'COMPLETED' ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 mt-0.5 shrink-0" />
                  ) : w.status === 'REJECTED' ? (
                    <XCircle className="w-5 h-5 text-rose-600 mt-0.5 shrink-0" />
                  ) : (
                    <div className="w-5 h-5 rounded-full border-2 border-slate-300 mt-0.5 shrink-0" />
                  )}
                  <div className="w-full space-y-1">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                      <span>{w.label === 'Pengajuan Draft ST' ? 'Pengajuan Surat Tugas' : w.label}</span>
                      <span className="text-slate-400 font-normal">{w.tanggal || 'Menunggu'}</span>
                    </div>
                    <p className="text-xs text-slate-600">Aktor: {w.actor}</p>
                    {w.catatan && <p className="text-xs text-slate-500 bg-[#F5F7FB] p-2.5 rounded-xl">{w.catatan}</p>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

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

