import { useMemo, useState } from 'react';
import { Download, X } from 'lucide-react';
import type { AjuanSuratTugas } from '@/types';
import { toIsoDateString as toLocalYmd } from '@/utils/formatter';
import { calculateTaskJP, getJenisDinas, hasLaporan } from '@/utils/penugasanHelpers';

const getOffsetYmd = (daysAgo: number): string => {
  const dt = new Date();
  dt.setDate(dt.getDate() - daysAgo);
  return toLocalYmd(dt);
};

interface UnduhRekapJpModalProps {
  isOpen: boolean;
  tasks: AjuanSuratTugas[];
  onClose: () => void;
}

export const UnduhRekapJpModal = ({ isOpen, tasks, onClose }: UnduhRekapJpModalProps) => {
  const [rekapStartDate, setRekapStartDate] = useState<string>(() => toLocalYmd(new Date()));
  const [rekapEndDate, setRekapEndDate] = useState<string>(() => toLocalYmd(new Date()));
  const [emptyMsg, setEmptyMsg] = useState('');

  const rekapFilteredTasks = useMemo(() => {
    const start = rekapStartDate || '0000-01-01';
    const end = rekapEndDate || '9999-12-31';
    return tasks.filter((t) => {
      const tStart = t.tanggalMulai;
      const tEnd = t.tanggalSelesai || t.tanggalMulai;
      return tStart <= end && tEnd >= start;
    });
  }, [tasks, rekapStartDate, rekapEndDate]);

  if (!isOpen) return null;

  const handleDownloadCsvRekap = () => {
    if (rekapFilteredTasks.length === 0) {
      setEmptyMsg('Tidak ada data penugasan pada rentang tanggal yang dipilih.');
      return;
    }
    setEmptyMsg('');

    const escapeCsv = (val: string | number) => {
      const raw = String(val ?? '');
      const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
      return `"${safe.replace(/"/g, '""')}"`;
    };

    const headers = [
      'No',
      'Nomor Surat',
      'Perihal',
      'Unit Kerja',
      'Jenis Dinas',
      'Lokasi',
      'Tanggal Mulai',
      'Tanggal Selesai',
      'Beban JP',
      'Status Laporan',
    ];

    const rows = rekapFilteredTasks.map((t, idx) => [
      idx + 1,
      t.nomorSurat,
      t.perihal,
      t.unitKerja,
      getJenisDinas(t.lokasiPenugasan),
      t.lokasiPenugasan,
      t.tanggalMulai,
      t.tanggalSelesai || t.tanggalMulai,
      calculateTaskJP(t.tanggalMulai, t.tanggalSelesai),
      hasLaporan(t) ? 'Sudah Diunggah' : 'Belum Diunggah',
    ]);

    const csvContent =
      '\uFEFF' + [headers, ...rows].map((row) => row.map(escapeCsv).join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Rekap_Penugasan_${rekapStartDate || 'awal'}_sd_${rekapEndDate || 'akhir'}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
          <div>
            <h3 className="text-base font-bold text-slate-900">Unduh Rekap Penugasan</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Pilih rentang tanggal untuk mencetak atau mengunduh rekap beban JP.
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

        <div className="space-y-2.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Pilih Cepat</p>
          <div className="flex flex-wrap gap-2">
            {[
              { label: 'Hari Ini', start: getOffsetYmd(0), end: getOffsetYmd(0) },
              { label: '2 Hari Terakhir', start: getOffsetYmd(2), end: getOffsetYmd(0) },
              { label: '7 Hari Terakhir', start: getOffsetYmd(7), end: getOffsetYmd(0) },
              {
                label: 'Bulan Ini',
                start: `${toLocalYmd(new Date()).slice(0, 8)}01`,
                end: getOffsetYmd(0),
              },
            ].map((preset) => {
              const isActive = rekapStartDate === preset.start && rekapEndDate === preset.end;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setRekapStartDate(preset.start);
                    setRekapEndDate(preset.end);
                    setEmptyMsg('');
                  }}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    isActive
                      ? 'bg-[#29226D] text-white shadow-xs'
                      : 'bg-[#F5F7FB] text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Dari Tanggal</label>
            <input
              type="date"
              value={rekapStartDate}
              onChange={(e) => {
                setRekapStartDate(e.target.value);
                setEmptyMsg('');
              }}
              className="w-full rounded-2xl bg-[#F5F7FB] px-3.5 py-2.5 text-xs text-slate-700 outline-none focus:bg-white focus:ring-2 focus:ring-[#29226D]/25"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Sampai Tanggal</label>
            <input
              type="date"
              value={rekapEndDate}
              onChange={(e) => {
                setRekapEndDate(e.target.value);
                setEmptyMsg('');
              }}
              className="w-full rounded-2xl bg-[#F5F7FB] px-3.5 py-2.5 text-xs text-slate-700 outline-none focus:bg-white focus:ring-2 focus:ring-[#29226D]/25"
            />
          </div>
        </div>

        <div className="rounded-2xl bg-[#F5F7FB] px-4 py-3 text-xs text-slate-600 flex items-center justify-between">
          <span>Data ditemukan pada rentang ini:</span>
          <strong className="text-[#29226D]">{rekapFilteredTasks.length} penugasan</strong>
        </div>

        {emptyMsg && (
          <p className="text-xs font-medium text-rose-600">{emptyMsg}</p>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              onClose();
              window.print();
            }}
            className="rounded-2xl bg-[#F5F7FB] px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-200/70 cursor-pointer"
          >
            Cetak / PDF
          </button>
          <button
            type="button"
            onClick={handleDownloadCsvRekap}
            className="inline-flex items-center gap-1.5 rounded-2xl bg-[#29226D] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#1f1957] cursor-pointer shadow-sm"
          >
            <Download className="h-3.5 w-3.5" />
            Unduh CSV (Excel)
          </button>
        </div>
      </div>
    </div>
  );
};

