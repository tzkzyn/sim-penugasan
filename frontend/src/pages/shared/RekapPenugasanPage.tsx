import { useMemo, useState } from 'react';
import { UNIT_COLORS } from '@/data/dummyData';
import { usePenugasan } from '@/context/PenugasanContext';
import { usePokja } from '@/hooks/usePokja';
import { buildUnitKerjaOptions, hasLaporan, resolveLivePegawai } from '@/utils/penugasanHelpers';
import { UnduhRekapJpModal } from '@/components/penugasan/UnduhRekapJpModal';
import {
  BarChart3,
  Briefcase,
  Building2,
  ChevronDown,
  Download,
  Table2,
} from 'lucide-react';

type SubTab = 'tabelrekap' | 'unitkerja' | 'jabatan';

const SUB_TABS: { key: SubTab; label: string; icon: React.ReactNode }[] = [
  { key: 'tabelrekap', label: 'Tabel Rekap', icon: <Table2 className="w-3.5 h-3.5" /> },
  { key: 'unitkerja', label: 'Per Unit Kerja', icon: <Building2 className="w-3.5 h-3.5" /> },
  { key: 'jabatan', label: 'Per Jabatan', icon: <Briefcase className="w-3.5 h-3.5" /> },
];

const BAR_COLORS = ['#29226D', '#10b981', '#F59E0B', '#6366f1', '#ec4899', '#8b5cf6'];

const BarChart = ({
  data,
  maxValue,
  colorFn,
}: {
  data: { label: string; value: number }[];
  maxValue: number;
  colorFn: (label: string, index: number) => string;
}) => (
  <div className="space-y-3">
    {data.map((item, i) => (
      <div key={item.label} className="flex items-center gap-3">
        <div className="w-44 sm:w-56 text-right text-xs font-semibold text-slate-700 truncate shrink-0" title={item.label}>
          {item.label}
        </div>
        <div className="flex-1 bg-slate-100 rounded-full h-7 relative overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-500 ease-out flex items-center justify-end pr-2.5"
            style={{
              width: maxValue > 0 ? `${Math.max((item.value / maxValue) * 100, 5)}%` : '5%',
              background: colorFn(item.label, i),
            }}
          >
            <span className="text-[11px] font-bold text-white drop-shadow-xs">{item.value}</span>
          </div>
        </div>
      </div>
    ))}
  </div>
);

export const RekapPenugasanPage = ({ embedded = false }: { embedded?: boolean }) => {
  const { tasks, pegawaiList } = usePenugasan();
  const { pokjas } = usePokja();
  const [tahun, setTahun] = useState(() => new Date().getFullYear());
  const [bulan, setBulan] = useState<number | 'Semua'>('Semua');
  const [subTab, setSubTab] = useState<SubTab>('tabelrekap');
  const [jabatanFilter, setJabatanFilter] = useState<string>('Semua');
  const [unitKerjaFilter, setUnitKerjaFilter] = useState<string>('Semua');
  const [isRekapModalOpen, setIsRekapModalOpen] = useState(false);

  const completedTasks = useMemo(
    () => tasks.filter((st) => st.status === 'SURAT_TERBIT' && hasLaporan(st)),
    [tasks],
  );

  // Hanya hitung penugasan yang sudah terbit & selesai dilaporkan
  const penugasanData = useMemo(() => {
    return completedTasks
      .filter((st) => {
        const matchTahun = st.tanggalMulai.startsWith(String(tahun));
        if (!matchTahun) return false;
        if (bulan === 'Semua') return true;
        const monthStr = st.tanggalMulai.split('-')[1];
        return Number(monthStr) === bulan;
      })
      .flatMap((st) =>
        st.pegawaiDitugaskan.map((peg) => ({
          pegawai: resolveLivePegawai(peg, pegawaiList),
          suratTugas: st,
        })),
      );
  }, [completedTasks, pegawaiList, tahun, bulan]);

  const jabatanOptions = useMemo(() => {
    const set = new Set<string>();
    pegawaiList.forEach((p) => {
      if (p.jabatan?.trim()) set.add(p.jabatan.trim());
    });
    penugasanData.forEach((e) => {
      if (e.pegawai.jabatan?.trim()) set.add(e.pegawai.jabatan.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [pegawaiList, penugasanData]);

  const unitOptions = useMemo(
    () =>
      buildUnitKerjaOptions(pokjas, [
        ...pegawaiList.map((p) => p.unitKerja),
        ...penugasanData.map((e) => e.pegawai.unitKerja),
      ]).map((u) => u.kode),
    [pokjas, pegawaiList, penugasanData],
  );

  // Rekap per pegawai (terurut dari terbanyak)
  const rekapTableData = useMemo(() => {
    const countMap = new Map<
      string,
      { id: string; nip: string; nama: string; jabatan: string; unitKerja: string; total: number }
    >();
    penugasanData.forEach((e) => {
      const key =
        e.pegawai.nip && e.pegawai.nip !== '-'
          ? `nip:${e.pegawai.nip}`
          : `id:${e.pegawai.id || e.pegawai.nama}`;
      const existing = countMap.get(key);
      if (existing) {
        existing.total += 1;
      } else {
        countMap.set(key, {
          id: e.pegawai.id,
          nip: e.pegawai.nip,
          nama: e.pegawai.nama,
          jabatan: e.pegawai.jabatan || '-',
          unitKerja: e.pegawai.unitKerja || 'RBI',
          total: 1,
        });
      }
    });
    return Array.from(countMap.values()).sort(
      (a, b) => b.total - a.total || a.nama.localeCompare(b.nama, 'id'),
    );
  }, [penugasanData]);

  const topPegawai = useMemo(() => rekapTableData.slice(0, 6), [rekapTableData]);

  const jabatanChartData = useMemo(() => {
    const entries =
      jabatanFilter === 'Semua'
        ? penugasanData
        : penugasanData.filter((e) => e.pegawai.jabatan === jabatanFilter);
    const countMap = new Map<string, number>();
    entries.forEach((e) => {
      const jab = e.pegawai.jabatan || 'Lainnya';
      countMap.set(jab, (countMap.get(jab) || 0) + 1);
    });
    const labels = jabatanFilter === 'Semua' ? jabatanOptions : [jabatanFilter];
    return labels.map((j) => ({ label: j, value: countMap.get(j) || 0 }));
  }, [penugasanData, jabatanFilter, jabatanOptions]);

  const unitKerjaChartData = useMemo(() => {
    const entries =
      unitKerjaFilter === 'Semua'
        ? penugasanData
        : penugasanData.filter((e) => e.pegawai.unitKerja === unitKerjaFilter);
    const countMap = new Map<string, number>();
    entries.forEach((e) => {
      const unit = e.pegawai.unitKerja || 'RBI';
      countMap.set(unit, (countMap.get(unit) || 0) + 1);
    });
    const labels = unitKerjaFilter === 'Semua' ? unitOptions : [unitKerjaFilter];
    return labels.map((u) => ({ label: u, value: countMap.get(u) || 0 }));
  }, [penugasanData, unitKerjaFilter, unitOptions]);

  const maxJabatan = Math.max(...jabatanChartData.map((d) => d.value), 1);
  const maxUnit = Math.max(...unitKerjaChartData.map((d) => d.value), 1);

  return (
    <div className={embedded ? 'space-y-5' : 'p-2 sm:p-4 max-w-7xl mx-auto space-y-5'}>
      {/* Header */}
      <div className={`flex flex-col sm:flex-row sm:items-center gap-4 ${embedded ? 'justify-end' : 'justify-between px-1 pt-1'}`}>
        {!embedded && (
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#29226D] text-white flex items-center justify-center shadow-sm shadow-[#29226D]/25 shrink-0">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900 tracking-tight">
                Rekap Penugasan Selesai
              </h1>
              <p className="text-xs text-slate-400">
                Rekapitulasi penugasan yang telah selesai dilaksanakan dan dilaporkan.
              </p>
            </div>
          </div>
        )}

        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="relative">
            <select
              value={bulan}
              onChange={(e) =>
                setBulan(e.target.value === 'Semua' ? 'Semua' : Number(e.target.value))
              }
              className="appearance-none bg-white rounded-2xl px-4 py-2.5 pr-9 text-xs font-semibold text-slate-600 shadow-[0_4px_16px_-6px_rgba(41,34,109,0.1)] focus:ring-2 focus:ring-[#29226D]/25 focus:outline-none cursor-pointer"
            >
              <option value="Semua">Semua Bulan</option>
              <option value="1">Januari</option>
              <option value="2">Februari</option>
              <option value="3">Maret</option>
              <option value="4">April</option>
              <option value="5">Mei</option>
              <option value="6">Juni</option>
              <option value="7">Juli</option>
              <option value="8">Agustus</option>
              <option value="9">September</option>
              <option value="10">Oktober</option>
              <option value="11">November</option>
              <option value="12">Desember</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          </div>

          <div className="relative">
            <select
              value={tahun}
              onChange={(e) => setTahun(Number(e.target.value))}
              className="appearance-none bg-white rounded-2xl px-4 py-2.5 pr-9 text-xs font-semibold text-slate-600 shadow-[0_4px_16px_-6px_rgba(41,34,109,0.1)] focus:ring-2 focus:ring-[#29226D]/25 focus:outline-none cursor-pointer"
            >
              {[2024, 2025, 2026, 2027].map((y) => (
                <option key={y} value={y}>
                  Tahun {y}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          </div>

          <button
            type="button"
            onClick={() => setIsRekapModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-2xl bg-[#29226D] px-4 py-2.5 text-xs font-semibold text-white shadow-sm shadow-[#29226D]/25 hover:bg-[#1f1957] transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Unduh Rekapan</span>
          </button>
        </div>
      </div>

      {/* Peringkat Pegawai (Minimalis) */}
      <div className="bg-white rounded-3xl shadow-[0_6px_24px_-8px_rgba(41,34,109,0.08)] p-6">
        <div className="flex items-center justify-between gap-2 mb-4">
          <h2 className="text-sm font-bold text-slate-900">
            Pegawai dengan Penugasan Selesai Terbanyak
          </h2>
          <span className="rounded-full bg-[#F5F7FB] px-3 py-1 text-xs font-semibold text-[#29226D]">
            {penugasanData.length} Selesai
          </span>
        </div>

        {topPegawai.length === 0 ? (
          <div className="rounded-2xl bg-[#F8FAFD] px-5 py-10 text-center text-xs text-slate-400">
            Belum ada penugasan yang selesai dilaporkan pada periode ini.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {topPegawai.map((peg, i) => (
              <div
                key={`${peg.nip}-${peg.id}`}
                className="flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl bg-[#F8FAFD] hover:bg-slate-100/80 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-7 h-7 rounded-xl flex items-center justify-center text-[11px] font-extrabold shrink-0 ${
                      i === 0
                        ? 'bg-[#29226D] text-white'
                        : 'bg-[#29226D]/10 text-[#29226D]'
                    }`}
                  >
                    #{i + 1}
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-bold text-slate-900 truncate" title={peg.nama}>
                      {peg.nama}
                    </h4>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-white text-[#29226D]">
                        {peg.unitKerja}
                      </span>
                      <span className="text-[11px] font-mono truncate text-slate-400">
                        {peg.nip}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0 pl-2">
                  <span className="text-base font-extrabold text-emerald-600">{peg.total}</span>
                  <p className="text-[10px] font-semibold uppercase text-slate-400">Selesai</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Kartu Utama: Tab + Daftar Mengambang / Grafik */}
      <div className="bg-white rounded-3xl shadow-[0_6px_24px_-8px_rgba(41,34,109,0.08)] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex bg-[#F5F7FB] p-1 rounded-2xl w-full sm:w-fit">
            {SUB_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setSubTab(tab.key)}
                className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                  subTab === tab.key
                    ? 'bg-[#29226D] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          {subTab === 'jabatan' && (
            <select
              value={jabatanFilter}
              onChange={(e) => setJabatanFilter(e.target.value)}
              className="w-full sm:w-56 rounded-2xl bg-[#F5F7FB] px-3.5 py-2 text-xs font-semibold text-slate-700 outline-none focus:bg-white focus:ring-2 focus:ring-[#29226D]/25"
            >
              <option value="Semua">Semua Jabatan</option>
              {jabatanOptions.map((j) => (
                <option key={j} value={j}>
                  {j}
                </option>
              ))}
            </select>
          )}

          {subTab === 'unitkerja' && (
            <select
              value={unitKerjaFilter}
              onChange={(e) => setUnitKerjaFilter(e.target.value)}
              className="w-full sm:w-48 rounded-2xl bg-[#F5F7FB] px-3.5 py-2 text-xs font-semibold text-slate-700 outline-none focus:bg-white focus:ring-2 focus:ring-[#29226D]/25"
            >
              <option value="Semua">Semua Unit Kerja</option>
              {unitOptions.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* a. Daftar Rekap Mengambang */}
        {subTab === 'tabelrekap' && (
          <div className="space-y-2.5">
            {rekapTableData.length === 0 ? (
              <div className="rounded-2xl bg-[#F8FAFD] px-5 py-12 text-center text-xs text-slate-400">
                Belum ada penugasan yang selesai dilaporkan pada periode ini.
              </div>
            ) : (
              <>
                <div className="hidden lg:grid grid-cols-12 gap-4 px-4 text-[11px] font-semibold text-slate-400">
                  <span className="col-span-1">No</span>
                  <span className="col-span-4">Nama Pegawai</span>
                  <span className="col-span-3">Jabatan</span>
                  <span className="col-span-2">Unit Kerja</span>
                  <span className="col-span-2 text-right">Total Selesai</span>
                </div>
                {rekapTableData.map((row, i) => (
                  <div
                    key={`${row.nip}-${row.id}`}
                    className="grid grid-cols-1 lg:grid-cols-12 items-start lg:items-center gap-3 rounded-2xl bg-[#F8FAFD] px-4 py-3.5 hover:bg-slate-100/80 transition-colors text-xs sm:text-sm"
                  >
                    <div className="lg:col-span-1 font-mono text-xs font-bold text-slate-400">#{i + 1}</div>
                    <div className="lg:col-span-4 min-w-0">
                      <p className="font-bold text-slate-900 truncate">{row.nama}</p>
                      <p className="font-mono text-[11px] text-slate-400">{row.nip}</p>
                    </div>
                    <div className="lg:col-span-3 text-xs text-slate-600 truncate">{row.jabatan}</div>
                    <div className="lg:col-span-2">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          UNIT_COLORS[row.unitKerja]
                            ? `${UNIT_COLORS[row.unitKerja].bg} ${UNIT_COLORS[row.unitKerja].text}`
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {row.unitKerja}
                      </span>
                    </div>
                    <div className="lg:col-span-2 lg:text-right">
                      <span className="inline-flex items-center justify-center px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 font-bold text-xs">
                        {row.total} Selesai
                      </span>
                    </div>
                  </div>
                ))}
              </>
            )}
          </div>
        )}

        {/* b. Grafik Per Unit Kerja */}
        {subTab === 'unitkerja' && (
          <div className="p-5 space-y-4">
            <BarChart
              data={unitKerjaChartData}
              maxValue={maxUnit}
              colorFn={(label, idx) =>
                UNIT_COLORS[label]?.hex || BAR_COLORS[idx % BAR_COLORS.length]
              }
            />
            {unitKerjaChartData.every((d) => d.value === 0) && (
              <p className="text-center text-sm text-slate-400 py-4">
                Belum ada data penugasan pada filter unit kerja ini.
              </p>
            )}
          </div>
        )}

        {/* c. Grafik Per Jabatan */}
        {subTab === 'jabatan' && (
          <div className="p-5 space-y-4">
            <BarChart
              data={jabatanChartData}
              maxValue={maxJabatan}
              colorFn={(_label, idx) => BAR_COLORS[idx % BAR_COLORS.length]}
            />
            {jabatanChartData.every((d) => d.value === 0) && (
              <p className="text-center text-sm text-slate-400 py-4">
                Belum ada data penugasan pada filter jabatan ini.
              </p>
            )}
          </div>
        )}
      </div>

      <UnduhRekapJpModal
        isOpen={isRekapModalOpen}
        tasks={completedTasks}
        onClose={() => setIsRekapModalOpen(false)}
      />
    </div>
  );
};
