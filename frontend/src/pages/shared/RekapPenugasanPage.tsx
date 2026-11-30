import { useMemo, useState } from 'react';
import { UNIT_COLORS } from '@/data/dummyData';
import { usePenugasan } from '@/context/PenugasanContext';
import { usePokja } from '@/hooks/usePokja';
import { buildUnitKerjaOptions, resolveLivePegawai } from '@/utils/penugasanHelpers';
import {
  BarChart3,
  Briefcase,
  Building2,
  ChevronDown,
  Table2,
  Trophy,
} from 'lucide-react';

type SubTab = 'tabelrekap' | 'unitkerja' | 'jabatan';

const SUB_TABS: { key: SubTab; label: string; icon: React.ReactNode }[] = [
  { key: 'tabelrekap', label: 'Tabel Rekap', icon: <Table2 className="w-3.5 h-3.5" /> },
  { key: 'unitkerja', label: 'Per Unit Kerja', icon: <Building2 className="w-3.5 h-3.5" /> },
  { key: 'jabatan', label: 'Per Jabatan', icon: <Briefcase className="w-3.5 h-3.5" /> },
];

const BAR_COLORS = ['#5D87FF', '#10b981', '#6366f1', '#f59e0b', '#ec4899', '#8b5cf6'];

const RANK_BADGE_STYLES = [
  'bg-amber-500 text-white',
  'bg-slate-600 text-white',
  'bg-orange-500 text-white',
  'bg-[#ECF2FF] text-[#5D87FF]',
  'bg-[#ECF2FF] text-[#5D87FF]',
  'bg-[#ECF2FF] text-[#5D87FF]',
];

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

export const RekapPenugasanPage = () => {
  const { tasks, pegawaiList } = usePenugasan();
  const { pokjas } = usePokja();
  const [tahun, setTahun] = useState(2026);
  const [bulan, setBulan] = useState<number | 'Semua'>('Semua');
  const [subTab, setSubTab] = useState<SubTab>('tabelrekap');
  const [jabatanFilter, setJabatanFilter] = useState<string>('Semua');
  const [unitKerjaFilter, setUnitKerjaFilter] = useState<string>('Semua');

  // Hanya hitung surat yang sudah terbit & sinkronkan identitas pegawai dengan tabel pegawai terbaru
  const penugasanData = useMemo(() => {
    return tasks
      .filter((st) => {
        if (st.status !== 'SURAT_TERBIT') return false;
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
  }, [tasks, pegawaiList, tahun, bulan]);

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
    <div className="p-2 sm:p-4 max-w-7xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-1 pt-1">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-[#ECF2FF] text-[#5D87FF] flex items-center justify-center shrink-0">
            <BarChart3 className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900 tracking-tight">
              Rekap Penugasan Pegawai
            </h1>
            <p className="text-xs text-slate-500">
              Data rekapitulasi surat tugas yang telah diterbitkan.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="relative">
            <select
              value={bulan}
              onChange={(e) =>
                setBulan(e.target.value === 'Semua' ? 'Semua' : Number(e.target.value))
              }
              className="appearance-none bg-white border border-slate-200 rounded-xl px-3.5 py-2 pr-8 text-xs sm:text-sm font-semibold text-slate-700 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:outline-none shadow-2xs cursor-pointer"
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
            <ChevronDown className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          </div>

          <div className="relative">
            <select
              value={tahun}
              onChange={(e) => setTahun(Number(e.target.value))}
              className="appearance-none bg-white border border-slate-200 rounded-xl px-3.5 py-2 pr-8 text-xs sm:text-sm font-semibold text-slate-700 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:outline-none shadow-2xs cursor-pointer"
            >
              {[2024, 2025, 2026, 2027].map((y) => (
                <option key={y} value={y}>
                  Tahun {y}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          </div>
        </div>
      </div>

      {/* Peringkat Pegawai */}
      <div className="bg-white rounded-2xl shadow-[0_6px_24px_-6px_rgba(30,64,175,0.08)] border border-slate-100 p-5">
        <div className="flex items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-500" />
            <h2 className="text-sm font-bold text-slate-800">
              Peringkat Pegawai dengan Penugasan Terbanyak
            </h2>
          </div>
          <span className="text-xs font-medium text-slate-400">
            Total {penugasanData.length} penugasan terbit
          </span>
        </div>

        {topPegawai.length === 0 ? (
          <p className="text-center text-sm text-slate-400 py-6">
            Belum ada surat tugas yang diterbitkan pada periode ini.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {topPegawai.map((peg, i) => (
              <div
                key={`${peg.nip}-${peg.id}`}
                className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-100 bg-[#F8FAFD] hover:bg-white hover:border-blue-100 hover:shadow-xs transition-all"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-extrabold shrink-0 ${
                      RANK_BADGE_STYLES[i] || RANK_BADGE_STYLES[3]
                    }`}
                  >
                    #{i + 1}
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-bold text-slate-800 truncate" title={peg.nama}>
                      {peg.nama}
                    </h4>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#ECF2FF] text-[#5D87FF]">
                        {peg.unitKerja}
                      </span>
                      <span className="text-[11px] text-slate-400 font-mono truncate">
                        {peg.nip}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0 pl-2">
                  <span className="text-lg font-extrabold text-[#5D87FF]">{peg.total}</span>
                  <p className="text-[10px] text-slate-400 font-semibold uppercase">Surat</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Kartu Utama: Tab + Tabel / Grafik */}
      <div className="bg-white rounded-2xl shadow-[0_6px_24px_-6px_rgba(30,64,175,0.08)] border border-slate-100 overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-100">
          <div className="flex bg-[#EEF3FB] p-1 rounded-full w-full sm:w-fit">
            {SUB_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setSubTab(tab.key)}
                className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs sm:text-sm font-semibold rounded-full transition-all cursor-pointer whitespace-nowrap ${
                  subTab === tab.key
                    ? 'bg-white text-[#1D4ED8] shadow-xs'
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
              className="w-full sm:w-56 rounded-xl border border-slate-200 bg-[#F8FAFD] px-3 py-2 text-xs sm:text-sm text-slate-700 outline-none focus:border-blue-500 focus:bg-white"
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
              className="w-full sm:w-48 rounded-xl border border-slate-200 bg-[#F8FAFD] px-3 py-2 text-xs sm:text-sm text-slate-700 outline-none focus:border-blue-500 focus:bg-white"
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

        {/* a. Tabel Rekap */}
        {subTab === 'tabelrekap' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F8FAFD] border-b border-slate-100 text-slate-500 text-[11px] uppercase tracking-wider font-bold">
                <tr>
                  <th className="px-5 py-3.5 w-12">No</th>
                  <th className="px-5 py-3.5">Nama Pegawai</th>
                  <th className="px-5 py-3.5">NIP</th>
                  <th className="px-5 py-3.5">Jabatan</th>
                  <th className="px-5 py-3.5">Unit Kerja</th>
                  <th className="px-5 py-3.5 text-center">Total Surat Tugas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rekapTableData.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-12 text-center text-slate-400">
                      Belum ada data penugasan terbit pada periode ini.
                    </td>
                  </tr>
                ) : (
                  rekapTableData.map((row, i) => (
                    <tr key={`${row.nip}-${row.id}`} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-5 py-3.5 text-slate-400 font-mono text-xs">{i + 1}</td>
                      <td className="px-5 py-3.5 font-semibold text-slate-800">{row.nama}</td>
                      <td className="px-5 py-3.5 font-mono text-xs text-slate-500">{row.nip}</td>
                      <td className="px-5 py-3.5 text-xs text-slate-600">{row.jabatan}</td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wider border ${
                            UNIT_COLORS[row.unitKerja]
                              ? `${UNIT_COLORS[row.unitKerja].bg} ${UNIT_COLORS[row.unitKerja].text} ${UNIT_COLORS[row.unitKerja].border}`
                              : 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          {row.unitKerja}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-center">
                        <span className="inline-flex items-center justify-center min-w-8 h-7 px-2.5 rounded-full bg-[#ECF2FF] text-[#5D87FF] font-bold text-xs">
                          {row.total} Surat
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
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
    </div>
  );
};
