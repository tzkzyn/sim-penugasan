import { useMemo, useState } from 'react';
import { FileImage, FileText, Printer, X } from 'lucide-react';
import { apiService } from '@/api/apiService';
import type { AjuanSuratTugas, Pegawai } from '@/types';
import { getPegawaiDinasStats, resolveLivePegawai } from '@/utils/penugasanHelpers';

export interface UnduhRekapPegawaiRow {
  id: string;
  nip: string;
  nama: string;
  jabatan: string;
  unitKerja: string;
  total: number;
  mingguIni: number;
  bulanIni: number;
}

interface UnduhRekapJpModalProps {
  isOpen: boolean;
  tasks: AjuanSuratTugas[];
  pegawaiList: Pegawai[];
  periodeLabel: string;
  onClose: () => void;
}

const BULAN_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const formatDateShortId = (d: Date): string =>
  `${d.getDate()} ${BULAN_NAMES[d.getMonth()] || ''} ${d.getFullYear()}`;

const drawRoundedRect = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) => {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
};

const renderRekapCanvas = (
  rows: UnduhRekapPegawaiRow[],
  periodeLabel: string,
): HTMLCanvasElement => {
  const scale = 2;
  const width = 1100;
  const padX = 44;
  const chartRows = rows.slice(0, 10);
  const rawMax = Math.max(...chartRows.map((r) => r.total), 1);
  const scaleMax = Math.max(rawMax, 10);

  const headerH = 104;
  const chartBlockH = 44 + chartRows.length * 46 + 24;
  const tableHeaderH = 42;
  const tableRowH = 44;
  const tableBlockH = tableHeaderH + rows.length * tableRowH + 36;
  const height = headerH + chartBlockH + tableBlockH + 40;

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;

  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.scale(scale, scale);

  // Latar belakang putih bersih
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Header
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 22px system-ui, -apple-system, sans-serif';
  ctx.fillText('Rekap Penugasan Pegawai', padX, 46);

  ctx.fillStyle = '#64748B';
  ctx.font = '500 13px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `Periode: ${periodeLabel} · Dicetak ${formatDateShortId(new Date())}`,
    padX,
    70,
  );

  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padX, 88);
  ctx.lineTo(width - padX, 88);
  ctx.stroke();

  // Kartu Grafik Top 1-10
  const chartTop = headerH;
  const cardW = width - padX * 2;
  const chartInnerH = 28 + chartRows.length * 46 + 16;
  drawRoundedRect(ctx, padX, chartTop, cardW, chartInnerH, 16);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.stroke();

  const labelStartX = padX + 24;
  const barStartX = padX + 320;
  const barWidth = cardW - 390;

  chartRows.forEach((row, idx) => {
    const rank = idx + 1;
    const rowY = chartTop + 26 + idx * 46;

    // Rank
    ctx.fillStyle = '#64748B';
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.fillText(`#${rank}`, labelStartX, rowY + 14);

    // Nama
    ctx.fillStyle = '#0F172A';
    ctx.font = rank === 1 ? '700 14px system-ui, -apple-system, sans-serif' : '600 14px system-ui, -apple-system, sans-serif';
    const maxName = row.nama.length > 28 ? `${row.nama.slice(0, 26)}...` : row.nama;
    ctx.fillText(maxName, labelStartX + 34, rowY + 11);

    // Sub-info jabatan & unit
    ctx.fillStyle = '#64748B';
    ctx.font = '400 11px system-ui, -apple-system, sans-serif';
    const sub = `${row.jabatan} · ${row.unitKerja}`;
    const subTrim = sub.length > 36 ? `${sub.slice(0, 34)}...` : sub;
    ctx.fillText(subTrim, labelStartX + 34, rowY + 28);

    // Track bar
    const trackY = rowY + 8;
    drawRoundedRect(ctx, barStartX, trackY, barWidth, 12, 6);
    ctx.fillStyle = '#F1F5F9';
    ctx.fill();

    // Fill bar
    const fillW = Math.max((row.total / scaleMax) * barWidth, 14);
    drawRoundedRect(ctx, barStartX, trackY, Math.min(fillW, barWidth), 12, 6);
    if (rank === 1) {
      const grad = ctx.createLinearGradient(barStartX, 0, barStartX + fillW, 0);
      grad.addColorStop(0, '#1E3A8A');
      grad.addColorStop(1, '#3B82F6');
      ctx.fillStyle = grad;
    } else if (rank === 2) {
      ctx.fillStyle = '#3B82F6';
    } else if (rank === 3) {
      ctx.fillStyle = '#60A5FA';
    } else {
      ctx.fillStyle = '#93C5FD';
    }
    ctx.fill();

    // Angka di ujung kanan
    ctx.fillStyle = rank === 1 ? '#1E3A8A' : '#0F172A';
    ctx.font = '700 14px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(String(row.total), padX + cardW - 22, rowY + 19);
    ctx.textAlign = 'left';
  });

  // Tabel Ringkasan Pegawai
  const tableTop = chartTop + chartInnerH + 24;
  ctx.fillStyle = '#64748B';
  ctx.font = '700 11px system-ui, -apple-system, sans-serif';
  ctx.fillText('NO', padX + 16, tableTop + 20);
  ctx.fillText('NAMA PEGAWAI', padX + 68, tableTop + 20);
  ctx.fillText('JABATAN', padX + 360, tableTop + 20);
  ctx.fillText('UNIT', padX + 620, tableTop + 20);
  ctx.fillText('MINGGU / BULAN', padX + 740, tableTop + 20);
  ctx.textAlign = 'right';
  ctx.fillText('TOTAL', padX + cardW - 18, tableTop + 20);
  ctx.textAlign = 'left';

  rows.forEach((row, idx) => {
    const ry = tableTop + 34 + idx * tableRowH;
    drawRoundedRect(ctx, padX, ry, cardW, 38, 12);
    ctx.fillStyle = '#F8FAFD';
    ctx.fill();

    ctx.fillStyle = '#64748B';
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillText(`#${idx + 1}`, padX + 16, ry + 23);

    ctx.fillStyle = '#0F172A';
    ctx.font = '700 13px system-ui, -apple-system, sans-serif';
    const rName = row.nama.length > 30 ? `${row.nama.slice(0, 28)}...` : row.nama;
    ctx.fillText(rName, padX + 68, ry + 18);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '400 11px monospace';
    ctx.fillText(row.nip, padX + 68, ry + 32);

    ctx.fillStyle = '#475569';
    ctx.font = '500 12px system-ui, -apple-system, sans-serif';
    const jab = row.jabatan.length > 28 ? `${row.jabatan.slice(0, 26)}...` : row.jabatan;
    ctx.fillText(jab, padX + 360, ry + 23);

    ctx.fillStyle = '#1E3A8A';
    ctx.font = '700 11px system-ui, -apple-system, sans-serif';
    ctx.fillText(row.unitKerja, padX + 620, ry + 23);

    ctx.fillStyle = '#475569';
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.fillText(`Mg: ${row.mingguIni} · Bln: ${row.bulanIni}`, padX + 740, ry + 23);

    ctx.fillStyle = '#047857';
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${row.total} Tugas`, padX + cardW - 18, ry + 23);
    ctx.textAlign = 'left';
  });

  return canvas;
};

export const UnduhRekapJpModal = ({
  isOpen,
  tasks,
  pegawaiList,
  periodeLabel,
  onClose,
}: UnduhRekapJpModalProps) => {
  const [emptyMsg, setEmptyMsg] = useState('');

  const summaryRows = useMemo<UnduhRekapPegawaiRow[]>(() => {
    const map = new Map<string, UnduhRekapPegawaiRow>();
    tasks.forEach((st) => {
      const involved =
        st.pegawaiDitugaskan.length > 0 ? st.pegawaiDitugaskan : [st.pengaju];
      involved.forEach((peg) => {
        const live = resolveLivePegawai(peg, pegawaiList);
        const key =
          live.nip && live.nip !== '-'
            ? `nip:${live.nip}`
            : `id:${live.id || live.nama}`;
        const existing = map.get(key);
        if (existing) {
          existing.total += 1;
        } else {
          const beban = getPegawaiDinasStats(live, tasks);
          map.set(key, {
            id: live.id,
            nip: live.nip || '-',
            nama: live.nama,
            jabatan: live.jabatan || '-',
            unitKerja: live.unitKerja || 'RBI',
            total: 1,
            mingguIni: beban.dinasMingguIni,
            bulanIni: beban.dinasBulanIni,
          });
        }
      });
    });
    return Array.from(map.values()).sort(
      (a, b) => b.total - a.total || a.nama.localeCompare(b.nama, 'id'),
    );
  }, [tasks, pegawaiList]);

  if (!isOpen) return null;

  const slugPeriode = periodeLabel.replace(/[^a-zA-Z0-9]+/g, '_');

  const handleDownloadImage = (format: 'png' | 'jpeg') => {
    if (summaryRows.length === 0) {
      setEmptyMsg('Belum ada data penugasan pada periode aktif.');
      return;
    }
    setEmptyMsg('');
    const canvas = renderRekapCanvas(summaryRows, periodeLabel);
    const mime = format === 'png' ? 'image/png' : 'image/jpeg';
    const ext = format === 'png' ? 'png' : 'jpg';
    const dataUrl = canvas.toDataURL(mime, 0.95);
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `Rekap_Penugasan_${slugPeriode}.${ext}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    void apiService.logAuditEvent(
      'EXPORT_DATA',
      `Rekap penugasan ${periodeLabel} (${format})`,
    );
    onClose();
  };

  const handleDownloadPdf = () => {
    if (summaryRows.length === 0) {
      setEmptyMsg('Belum ada data penugasan pada periode aktif.');
      return;
    }
    setEmptyMsg('');
    const canvas = renderRekapCanvas(summaryRows, periodeLabel);
    const imgData = canvas.toDataURL('image/png');
    const printWin = window.open('', '_blank', 'width=1024,height=768');
    if (!printWin) {
      setEmptyMsg('Izinkan pop-up pada browser untuk mencetak/menyimpan PDF.');
      return;
    }
    printWin.document.write(`
      <!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Rekap Penugasan Pegawai - ${periodeLabel}</title>
          <style>
            @page { size: A4 landscape; margin: 12mm; }
            body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #fff; text-align: center; }
            img { max-width: 100%; height: auto; }
          </style>
        </head>
        <body>
          <img src="${imgData}" alt="Rekap Penugasan Pegawai" />
        </body>
      </html>
    `);
    printWin.document.close();
    printWin.addEventListener('load', () => {
      printWin.focus();
      printWin.print();
    });
    void apiService.logAuditEvent(
      'EXPORT_DATA',
      `Rekap penugasan ${periodeLabel} (PDF)`,
    );
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
          <div>
            <h3 className="text-base font-bold text-slate-900">Unduh Rekap Penugasan</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Unduh grafik &amp; ringkasan pegawai ({periodeLabel}) dalam format PNG, JPG, atau PDF.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-[#F5F7FB] hover:text-slate-700 cursor-pointer"
            aria-label="Tutup modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="rounded-2xl bg-[#F5F7FB] px-4 py-3 text-xs text-slate-600 flex items-center justify-between">
          <span>Total Pegawai Tercatat</span>
          <span className="font-extrabold text-[#5A81FA]">{summaryRows.length} Pegawai</span>
        </div>

        {emptyMsg && (
          <div className="rounded-2xl bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {emptyMsg}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={() => handleDownloadImage('png')}
            className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-[#5A81FA] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#466BE0] transition cursor-pointer"
          >
            <FileImage className="h-4 w-4" />
            <span>PNG</span>
          </button>

          <button
            type="button"
            onClick={() => handleDownloadImage('jpeg')}
            className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-[#5A81FA] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#466BE0] transition cursor-pointer"
          >
            <FileImage className="h-4 w-4" />
            <span>JPG</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPdf}
            className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-slate-800 transition cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            <span>PDF</span>
          </button>
        </div>

        <div className="flex items-center justify-between pt-1 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1">
            <FileText className="h-3.5 w-3.5" />
            Langsung mengunduh grafik &amp; tabel ringkasan
          </span>
          <button
            type="button"
            onClick={onClose}
            className="font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            Batal
          </button>
        </div>
      </div>
    </div>
  );
};
