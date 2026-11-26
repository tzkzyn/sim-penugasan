import { CheckCircle2, Clock } from 'lucide-react';
import type { AjuanSuratTugas } from '@/types';
import { getTaskLaunchMeta } from '@/utils/penugasanHelpers';

export const TaskNewTodayBadge = ({ task }: { task: AjuanSuratTugas }) => {
  const { isNewToday } = getTaskLaunchMeta(task);
  if (!isNewToday) return null;

  return (
    <span className="inline-flex items-center rounded-full border border-[#5D87FF]/30 bg-[#ECF2FF] px-2 py-0.5 text-[10px] font-bold text-[#5D87FF] whitespace-nowrap">
      Baru Hari Ini
    </span>
  );
};

interface TaskLaunchTimestampInfoProps {
  task: AjuanSuratTugas;
  compact?: boolean;
  showPengaju?: boolean;
}

export const TaskLaunchTimestampInfo = ({
  task,
  compact = false,
  showPengaju = false,
}: TaskLaunchTimestampInfoProps) => {
  const meta = getTaskLaunchMeta(task);
  const hasPengaju = Boolean(showPengaju && task.pengaju?.nama);

  if (!meta.launchedLabel && !meta.publishedLabel && !hasPengaju) {
    return null;
  }

  return (
    <div
      className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 ${
        compact ? 'mt-1.5' : 'mt-2'
      }`}
    >
      {hasPengaju && (
        <span className="text-slate-500">
          Oleh: <strong className="font-semibold text-slate-700">{task.pengaju.nama}</strong>
        </span>
      )}
      {meta.launchedLabel && (
        <span className="inline-flex items-center gap-1 whitespace-nowrap">
          <Clock className="h-3 w-3 shrink-0 text-[#5D87FF]" />
          <span>
            Diluncurkan:{' '}
            <strong className="font-semibold text-slate-700">{meta.launchedLabel}</strong>
          </span>
        </span>
      )}
      {task.status === 'SURAT_TERBIT' && meta.publishedLabel && (
        <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200/80 bg-emerald-50 px-1.5 py-0.5 font-semibold text-emerald-700 whitespace-nowrap">
          <CheckCircle2 className="h-3 w-3 shrink-0" />
          <span>Terbit: {meta.publishedLabel}</span>
        </span>
      )}
    </div>
  );
};

export const TaskLaunchModalMetaCard = ({ task }: { task: AjuanSuratTugas }) => {
  const meta = getTaskLaunchMeta(task);
  if (!meta.launchedLabel && !meta.publishedLabel) {
    return null;
  }

  return (
    <div className="sm:col-span-2 rounded-2xl border border-blue-100 p-4 bg-[#F8FAFD] flex flex-wrap gap-x-6 gap-y-2">
      {meta.launchedLabel && (
        <div>
          <div className="text-[11px] font-semibold uppercase text-slate-500">
            Waktu Diluncurkan
          </div>
          <div className="text-xs font-bold text-slate-800 mt-0.5">
            {meta.launchedLabel}
          </div>
        </div>
      )}
      {meta.publishedLabel && (
        <div>
          <div className="text-[11px] font-semibold uppercase text-emerald-700">
            Waktu Terbit Resmi
          </div>
          <div className="text-xs font-bold text-emerald-700 mt-0.5">
            {meta.publishedLabel}
          </div>
        </div>
      )}
    </div>
  );
};

