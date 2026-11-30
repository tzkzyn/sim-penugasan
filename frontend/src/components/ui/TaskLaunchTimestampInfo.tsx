import { CheckCircle2, Clock } from 'lucide-react';
import type { AjuanSuratTugas } from '@/types';
import { getTaskLaunchMeta } from '@/utils/penugasanHelpers';

export const TaskNewTodayBadge = ({ task, inverted = false }: { task: AjuanSuratTugas; inverted?: boolean }) => {
  const { isNewToday } = getTaskLaunchMeta(task);
  if (!isNewToday) return null;

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold whitespace-nowrap ${
        inverted
          ? 'border-sky-300/30 bg-sky-400/20 text-sky-100'
          : 'border-[#5D87FF]/30 bg-[#ECF2FF] text-[#5D87FF]'
      }`}
    >
      Baru Hari Ini
    </span>
  );
};

interface TaskLaunchTimestampInfoProps {
  task: AjuanSuratTugas;
  compact?: boolean;
  showPengaju?: boolean;
  inverted?: boolean;
}

export const TaskLaunchTimestampInfo = ({
  task,
  compact = false,
  showPengaju = false,
  inverted = false,
}: TaskLaunchTimestampInfoProps) => {
  const meta = getTaskLaunchMeta(task);
  const hasPengaju = Boolean(showPengaju && task.pengaju?.nama);

  if (!meta.launchedLabel && !meta.publishedLabel && !hasPengaju) {
    return null;
  }

  return (
    <div
      className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] ${
        inverted ? 'text-indigo-200' : 'text-slate-500'
      } ${compact ? 'mt-1.5' : 'mt-2'}`}
    >
      {hasPengaju && (
        <span className={inverted ? 'text-indigo-200' : 'text-slate-500'}>
          Oleh:{' '}
          <strong className={`font-semibold ${inverted ? 'text-white' : 'text-slate-700'}`}>
            {task.pengaju.nama}
          </strong>
        </span>
      )}
      {meta.launchedLabel && (
        <span className="inline-flex items-center gap-1 whitespace-nowrap">
          <Clock className={`h-3 w-3 shrink-0 ${inverted ? 'text-amber-300' : 'text-[#5D87FF]'}`} />
          <span>
            Diluncurkan:{' '}
            <strong className={`font-semibold ${inverted ? 'text-white' : 'text-slate-700'}`}>
              {meta.launchedLabel}
            </strong>
          </span>
        </span>
      )}
      {task.status === 'SURAT_TERBIT' && meta.publishedLabel && (
        <span
          className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-semibold whitespace-nowrap ${
            inverted
              ? 'border-emerald-300/30 bg-emerald-400/20 text-emerald-200'
              : 'border-emerald-200/80 bg-emerald-50 text-emerald-700'
          }`}
        >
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

