import { useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import type { AjuanSuratTugas } from '@/types';
import { FileText } from 'lucide-react';
import { CetakSuratTugasModal } from '@/components/ui/CetakSuratTugasModal';
import { DraftPenugasanTab } from '@/components/admin/AdminTugasTabs';

export const TugasPage = () => {
  const [searchParams] = useSearchParams();
  const activeTab = searchParams.get('tab');
  const [suratToPrint, setSuratToPrint] = useState<AjuanSuratTugas | null>(null);
  const navigate = useNavigate();

  if (activeTab !== 'draft') {
    return <Navigate to="/admin/arsip" replace />;
  }

  return (
    <div className="space-y-6 max-w-[1400px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#5A81FA] text-white flex items-center justify-center shadow-sm shadow-[#5A81FA]/25 shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900 tracking-tight">Draft Surat Tugas</h1>
            <p className="text-xs text-slate-400">
              Kelola draft surat tugas yang tersimpan sebelum dikirim ke pimpinan.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigate('/admin/tugas/buat')}
          className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-[#5A81FA] px-5 py-2.5 text-xs font-bold text-white shadow-[0_8px_20px_-6px_rgba(90,129,250,0.45)] hover:bg-[#466BE0] transition cursor-pointer shrink-0"
        >
          + Buat Tugas Baru
        </button>
      </div>

      <div className="rounded-3xl bg-white p-5 sm:p-6 shadow-[0_6px_24px_-8px_rgba(90,129,250,0.08)]">
        <DraftPenugasanTab onPrint={setSuratToPrint} />
      </div>

      <CetakSuratTugasModal
        surat={suratToPrint}
        isOpen={Boolean(suratToPrint)}
        onClose={() => setSuratToPrint(null)}
      />
    </div>
  );
};
