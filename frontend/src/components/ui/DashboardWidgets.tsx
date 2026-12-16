import { useMemo } from 'react';
import { addDays, format, isSameDay, startOfWeek } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react';
import type { AjuanSuratTugas } from '@/types';
import { parseLocalDate } from '@/utils/formatter';

interface TaskCurveChartProps {
  tasks: AjuanSuratTugas[];
  mode: 'mingguan' | 'bulanan';
}

/** Grafik kurva SVG halus berwarna Amber untuk statistik penugasan tanpa library tambahan. */
export const UserTaskCurveChart = ({ tasks, mode }: TaskCurveChartProps) => {
  const { labels, values, maxVal } = useMemo(() => {
    if (mode === 'mingguan') {
      const baseWeek = startOfWeek(new Date(), { weekStartsOn: 1 });
      const dayLabels = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
      const counts = dayLabels.map((_, idx) => {
        const day = addDays(baseWeek, idx);
        return tasks.filter((t) => {
          const s = parseLocalDate(t.tanggalMulai);
          const e = parseLocalDate(t.tanggalSelesai) || s;
          if (!s || !e) return false;
          return day >= s && day <= e;
        }).length;
      });
      return {
        labels: dayLabels,
        values: counts,
        maxVal: Math.max(...counts, 4),
      };
    }

    const monthLabels = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agt', 'Sep', 'Okt', 'Nov', 'Des'];
    const counts = monthLabels.map((_, monthIdx) =>
      tasks.filter((t) => {
        const d = parseLocalDate(t.tanggalMulai);
        return d ? d.getMonth() === monthIdx : false;
      }).length,
    );
    return {
      labels: monthLabels,
      values: counts,
      maxVal: Math.max(...counts, 4),
    };
  }, [tasks, mode]);

  const width = 560;
  const height = 155;
  const padX = 24;
  const padTop = 18;
  const padBottom = 26;
  const chartW = width - padX * 2;
  const chartH = height - padTop - padBottom;

  const points = values.map((val, idx) => {
    const x =
      values.length > 1
        ? padX + (idx / (values.length - 1)) * chartW
        : padX + chartW / 2;
    const y = padTop + chartH - (val / maxVal) * chartH;
    return { x, y, val };
  });

  const smoothLine = useMemo(() => {
    if (points.length === 0) return '';
    if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
    let d = `M ${points[0].x} ${points[0].y}`;
    for (let i = 0; i < points.length - 1; i += 1) {
      const p0 = points[i];
      const p1 = points[i + 1];
      const cx = (p0.x + p1.x) / 2;
      d += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
    }
    return d;
  }, [points]);

  const areaPath =
    points.length > 0
      ? `${smoothLine} L ${points[points.length - 1].x} ${padTop + chartH} L ${points[0].x} ${padTop + chartH} Z`
      : '';

  const peakIdx = values.reduce(
    (best, cur, idx, arr) => (cur >= arr[best] ? idx : best),
    0,
  );
  const peakPoint = points[peakIdx];

  return (
    <div className="w-full">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-40 overflow-visible">
        <defs>
          <linearGradient id="amberCurveFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#F97316" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#F97316" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {[0, 0.33, 0.66, 1].map((ratio, idx) => {
          const y = padTop + chartH * (1 - ratio);
          return (
            <line
              key={idx}
              x1={padX}
              x2={width - padX}
              y1={y}
              y2={y}
              stroke="#EEF2F8"
              strokeWidth="1"
            />
          );
        })}

        {areaPath && <path d={areaPath} fill="url(#amberCurveFill)" />}
        {smoothLine && (
          <path
            d={smoothLine}
            fill="none"
            stroke="#F97316"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        )}

        {peakPoint && (
          <g>
            <circle cx={peakPoint.x} cy={peakPoint.y} r="5.5" fill="#FFFFFF" stroke="#F97316" strokeWidth="2.5" />
            <title>{`${labels[peakIdx]}: ${peakPoint.val} tugas`}</title>
          </g>
        )}

        {points.map((pt, idx) => (
          <text
            key={labels[idx]}
            x={pt.x}
            y={height - 6}
            textAnchor="middle"
            className="fill-slate-400 text-[10px] font-medium"
          >
            {labels[idx]}
          </text>
        ))}
      </svg>
    </div>
  );
};

interface RingMetricItem {
  label: string;
  count: number;
  color: string;
}

/** Ring progres multi-lapis bergaya radial Checkup pada referensi UI. */
export const UserMultiRingProgress = ({
  items,
  total,
}: {
  items: RingMetricItem[];
  total: number;
}) => {
  const safeTotal = Math.max(total, 1);
  const radii = [36, 28, 20, 12];

  if (items.length === 1) {
    const item = items[0];
    const r = 34;
    const circumference = 2 * Math.PI * r;
    const pct = item.count === 0 ? 0 : Math.min(Math.max(item.count / safeTotal, 0.12), 1);
    const dash = item.count === 0 ? 0 : circumference * pct * 0.88;

    return (
      <div className="flex items-center gap-4 pt-1">
        <div className="relative w-[76px] h-[76px] shrink-0">
          <svg viewBox="0 0 92 92" className="w-full h-full -rotate-90">
            <circle
              cx="46"
              cy="46"
              r={r}
              fill="none"
              stroke="#F1F5F9"
              strokeWidth="7"
            />
            {item.count > 0 && (
              <circle
                cx="46"
                cy="46"
                r={r}
                fill="none"
                stroke={item.color}
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={`${dash} ${circumference}`}
              />
            )}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-lg font-extrabold text-slate-900 leading-none">
              {item.count}
            </span>
            <span className="text-[9px] font-semibold text-slate-400 mt-0.5">
              Surat
            </span>
          </div>
        </div>

        <div className="min-w-0 flex-1 flex flex-col justify-center gap-0.5">
          <div className="flex items-center gap-2">
            <span
              className="h-2.5 w-2.5 rounded-full shrink-0"
              style={{ backgroundColor: item.color }}
            />
            <span className="text-xs font-bold text-slate-700 truncate">
              {item.label}
            </span>
          </div>
          <span className="text-[11px] font-medium text-slate-400 pl-[18px] truncate">
            Penugasan tercatat
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between gap-3">
      <svg viewBox="0 0 92 92" className="w-24 h-24 shrink-0 -rotate-90">
        {items.slice(0, 4).map((item, idx) => {
          const r = radii[idx];
          const circumference = 2 * Math.PI * r;
          const pct = Math.min(Math.max(item.count / safeTotal, 0.08), 1);
          const dash = item.count === 0 ? 0 : circumference * pct * 0.85;
          return (
            <g key={item.label}>
              <circle
                cx="46"
                cy="46"
                r={r}
                fill="none"
                stroke="#F1F5F9"
                strokeWidth="5"
              />
              {item.count > 0 && (
                <circle
                  cx="46"
                  cy="46"
                  r={r}
                  fill="none"
                  stroke={item.color}
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeDasharray={`${dash} ${circumference}`}
                />
              )}
            </g>
          );
        })}
      </svg>

      <div className="space-y-1.5 min-w-0 flex-1">
        {items.map((item) => (
          <div key={item.label} className="flex items-center justify-between gap-2 text-[11px]">
            <span className="flex items-center gap-1.5 text-slate-500 truncate">
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: item.color }}
              />
              <span className="truncate">{item.label}</span>
            </span>
            <span className="font-bold text-slate-800 shrink-0">{item.count}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

interface WeeklyCalendarStripProps {
  weekOffset: number;
  onChangeWeek: (delta: number) => void;
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
  tasks: AjuanSuratTugas[];
  onOpenFullCalendar: () => void;
}

export const UserWeeklyCalendarStrip = ({
  weekOffset,
  onChangeWeek,
  selectedDate,
  onSelectDate,
  tasks,
  onOpenFullCalendar,
}: WeeklyCalendarStripProps) => {
  const weekStart = useMemo(() => {
    const base = startOfWeek(new Date(), { weekStartsOn: 1 });
    return addDays(base, weekOffset * 7);
  }, [weekOffset]);

  const days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart],
  );

  const monthTitle = format(days[3], 'MMMM', { locale: idLocale });

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-bold text-slate-800">Jadwal Penugasan</h3>
          <div className="flex items-center gap-0.5 text-slate-400">
            <button
              type="button"
              onClick={() => onChangeWeek(-1)}
              className="p-1 rounded-lg hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              aria-label="Minggu sebelumnya"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onChangeWeek(1)}
              className="p-1 rounded-lg hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              aria-label="Minggu berikutnya"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenFullCalendar}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:border-[#5A81FA]/40 hover:text-[#5A81FA] transition cursor-pointer"
        >
          <CalendarIcon className="w-3 h-3 text-slate-400" />
          <span className="capitalize">{monthTitle}</span>
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center">
        {days.map((day) => {
          const isSelected = isSameDay(day, selectedDate);
          const hasTask = tasks.some((t) => {
            const s = parseLocalDate(t.tanggalMulai);
            const e = parseLocalDate(t.tanggalSelesai) || s;
            return Boolean(s && e && day >= s && day <= e);
          });
          const hasPending = tasks.some((t) => {
            if (t.status === 'SURAT_TERBIT' || t.status === 'DITOLAK') return false;
            const s = parseLocalDate(t.tanggalMulai);
            const e = parseLocalDate(t.tanggalSelesai) || s;
            return Boolean(s && e && day >= s && day <= e);
          });

          return (
            <button
              key={day.toISOString()}
              type="button"
              onClick={() => onSelectDate(day)}
              className={`flex flex-col items-center justify-center rounded-xl py-2 transition cursor-pointer ${
                isSelected
                  ? 'bg-[#F97316] text-white shadow-sm shadow-amber-500/30'
                  : 'hover:bg-slate-100 text-slate-700'
              }`}
            >
              <span
                className={`text-[10px] font-medium ${
                  isSelected ? 'text-amber-50' : 'text-slate-400'
                }`}
              >
                {format(day, 'EEE', { locale: idLocale })}
              </span>
              <span className="mt-1 text-xs font-bold">{format(day, 'd')}</span>
              <span className="mt-1 flex items-center gap-0.5 h-1.5">
                {hasTask && (
                  <span
                    className={`h-1 w-1 rounded-full ${
                      isSelected ? 'bg-white' : 'bg-[#5A81FA]'
                    }`}
                  />
                )}
                {hasPending && (
                  <span
                    className={`h-1 w-1 rounded-full ${
                      isSelected ? 'bg-amber-100' : 'bg-rose-500'
                    }`}
                  />
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

