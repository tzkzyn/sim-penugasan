import { useEffect, useMemo, useState } from 'react';

export interface TopPegawaiChartItem {
  id: string;
  nama: string;
  jabatan: string;
  unitKerja: string;
  total: number;
}

interface TopPegawaiChartProps {
  items: TopPegawaiChartItem[];
  totalPenugasan: number;
  onSelectPegawai?: (nama: string) => void;
}

interface DisplayRow {
  key: string;
  rankLabel: string;
  rankNumber: number;
  nama: string;
  subInfo: string;
  value: number;
  pct: number;
  tooltipDetail?: string;
  isGrouped?: boolean;
}

const getBarBackground = (rankNumber: number, isGrouped?: boolean): string => {
  if (isGrouped) return '#CBD5E1';
  if (rankNumber === 1) return 'linear-gradient(90deg, #1E3A8A 0%, #3B82F6 100%)';
  if (rankNumber === 2) return '#3B82F6';
  if (rankNumber === 3) return '#60A5FA';
  return '#93C5FD';
};

export const TopPegawaiChart = ({
  items,
  totalPenugasan,
  onSelectPegawai,
}: TopPegawaiChartProps) => {
  const [mounted, setMounted] = useState(false);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setMounted(true));
    return () => window.cancelAnimationFrame(frame);
  }, [items]);

  const { rows, scaleMax } = useMemo(() => {
    const topSlice = items.slice(0, 10);
    if (topSlice.length === 0) {
      return { rows: [] as DisplayRow[], scaleMax: 10 };
    }

    const rawMax = Math.max(...topSlice.map((item) => item.total), 1);
    const computedScaleMax = Math.max(rawMax, 10);
    const denom = Math.max(totalPenugasan, 1);

    const lastVal = topSlice[topSlice.length - 1].total;
    const sameLastStartIdx = topSlice.findIndex((item) => item.total === lastVal);
    const tiedTailCount = topSlice.length - sameLastStartIdx;

    const result: DisplayRow[] = [];

    if (tiedTailCount >= 3 && sameLastStartIdx > 0) {
      const headItems = topSlice.slice(0, sameLastStartIdx);
      const tailItems = topSlice.slice(sameLastStartIdx);

      headItems.forEach((item, idx) => {
        result.push({
          key: `${item.id}-${idx}`,
          rankLabel: `#${idx + 1}`,
          rankNumber: idx + 1,
          nama: item.nama,
          subInfo: `${item.jabatan} · ${item.unitKerja}`,
          value: item.total,
          pct: Math.round((item.total / denom) * 100),
        });
      });

      const firstTail = tailItems[0];
      const remainingTied = tailItems.slice(1);
      const groupStartRank = sameLastStartIdx + 2;
      const groupEndRank = topSlice.length;

      result.push({
        key: `${firstTail.id}-first-tail`,
        rankLabel: `#${sameLastStartIdx + 1}`,
        rankNumber: sameLastStartIdx + 1,
        nama: firstTail.nama,
        subInfo: `${firstTail.jabatan} · ${firstTail.unitKerja}`,
        value: firstTail.total,
        pct: Math.round((firstTail.total / denom) * 100),
      });

      result.push({
        key: 'grouped-tail',
        rankLabel: `#${groupStartRank}–${groupEndRank}`,
        rankNumber: groupStartRank,
        nama: `dan ${remainingTied.length} lainnya`,
        subInfo: `${remainingTied.length} pegawai`,
        value: lastVal,
        pct: Math.round((lastVal / denom) * 100),
        tooltipDetail: remainingTied.map((t) => t.nama).join(', '),
        isGrouped: true,
      });
    } else {
      topSlice.forEach((item, idx) => {
        result.push({
          key: `${item.id}-${idx}`,
          rankLabel: `#${idx + 1}`,
          rankNumber: idx + 1,
          nama: item.nama,
          subInfo: `${item.jabatan} · ${item.unitKerja}`,
          value: item.total,
          pct: Math.round((item.total / denom) * 100),
        });
      });
    }

    return { rows: result, scaleMax: computedScaleMax };
  }, [items, totalPenugasan]);

  return (
    <div className="rounded-2xl bg-white border border-[#E2E8F0] shadow-[0_2px_10px_-4px_rgba(15,23,42,0.06)] p-4 sm:p-5">
      <div className="space-y-1.5">
        {rows.map((row) => {
          const isFirst = row.rankNumber === 1 && !row.isGrouped;
          const widthPct = Math.min((row.value / scaleMax) * 100, 100);
          const isHovered = hoveredKey === row.key;

          return (
            <div
              key={row.key}
              onMouseEnter={() => setHoveredKey(row.key)}
              onMouseLeave={() => setHoveredKey(null)}
              onClick={() => {
                if (!row.isGrouped && onSelectPegawai) {
                  onSelectPegawai(row.nama);
                }
              }}
              className={`group relative flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3 rounded-xl px-2.5 py-1.5 transition-colors ${
                !row.isGrouped && onSelectPegawai
                  ? 'hover:bg-slate-50/90 cursor-pointer'
                  : 'hover:bg-slate-50/60'
              }`}
            >
              {/* Kolom Kiri: Rank + Nama + Sub-info (dekat dengan bar) */}
              <div className="sm:w-64 shrink-0 flex items-baseline gap-2 min-w-0">
                <span className="text-[11px] font-medium text-[#64748B] w-9 shrink-0 tabular-nums">
                  {row.rankLabel}
                </span>
                <div className="min-w-0">
                  <p
                    className={`text-sm truncate leading-snug ${
                      row.isGrouped
                        ? 'font-medium italic text-[#64748B]'
                        : isFirst
                          ? 'font-semibold text-[#0F172A]'
                          : 'font-medium text-[#0F172A]'
                    }`}
                  >
                    {row.nama}
                  </p>
                  <p className="text-[11px] text-[#64748B] truncate leading-tight">
                    {row.subInfo}
                  </p>
                </div>
              </div>

              {/* Kolom Kanan: Track tipis + Bar + Angka sejajar di ujung kanan track */}
              <div className="flex-1 min-w-0 flex items-center gap-3.5">
                <div className="flex-1 h-3 rounded-full bg-[#F1F5F9] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500 ease-out group-hover:brightness-95"
                    style={{
                      width: mounted ? `${Math.max(widthPct, 4)}%` : '0%',
                      background: getBarBackground(row.rankNumber, row.isGrouped),
                    }}
                  />
                </div>
                <span
                  className={`text-sm font-bold tabular-nums w-8 text-right shrink-0 ${
                    isFirst ? 'text-[#1E3A8A]' : 'text-[#0F172A]'
                  }`}
                >
                  {row.value}
                </span>
              </div>

              {/* Tooltip Hover */}
              {isHovered && (
                <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 -top-9 z-20 max-w-xs sm:max-w-md rounded-xl bg-[#0F172A] px-3 py-1.5 text-[11px] text-white shadow-lg">
                  <span className="font-semibold">
                    {row.isGrouped ? row.tooltipDetail : row.nama}
                  </span>
                  <span className="text-slate-300">
                    {' '}
                    · {row.value} surat tugas ({row.pct}%)
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
