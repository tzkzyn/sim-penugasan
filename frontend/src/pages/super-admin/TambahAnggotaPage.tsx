import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  UserPlus,
  Save,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
  Upload,
  Download,
  X,
} from 'lucide-react';
import { apiService } from '@/api/apiService';
import { usePenugasan } from '@/context/PenugasanContext';
import {
  downloadTemplatePegawaiXlsx,
  parsePegawaiExcelFile,
  type ImportedPegawaiRow,
} from '@/utils/excelImport';

export const TambahAnggotaPage = () => {
  const navigate = useNavigate();
  const { addPegawai, importPegawaiBulk } = usePenugasan();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [formData, setFormData] = useState({
    nama: '',
    nip: '',
    pangkat: '',
    golongan: '',
    jabatan: '',
  });
  const [isSaved, setIsSaved] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // State Import Excel
  const [excelFileName, setExcelFileName] = useState<string | null>(null);
  const [excelRows, setExcelRows] = useState<ImportedPegawaiRow[]>([]);
  const [isImporting, setIsImporting] = useState(false);
  const [importSummary, setImportSummary] = useState<{
    inserted: { id: string; nama: string; nip: string; jabatan: string }[];
    skipped: { row: number; nama: string; nip: string; reason: string }[];
  } | null>(null);

  const handleExcelFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setImportSummary(null);

    try {
      const parsed = await parsePegawaiExcelFile(file);
      setExcelFileName(file.name);
      setExcelRows(parsed);
    } catch (err) {
      setExcelFileName(null);
      setExcelRows([]);
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membaca file Excel.');
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleImportSubmit = async () => {
    if (isImporting || excelRows.length === 0) return;
    const validRows = excelRows.filter((r) => !r.error);
    const previewSkipped = excelRows
      .filter((r) => Boolean(r.error))
      .map((r) => ({
        row: r.rowNumber,
        nama: r.nama || '-',
        nip: r.nip || '-',
        reason: r.error || 'Data tidak valid.',
      }));

    if (validRows.length === 0) {
      setImportSummary({
        inserted: [],
        skipped: previewSkipped,
      });
      return;
    }

    setErrorMsg(null);
    setIsImporting(true);
    const res = await importPegawaiBulk(
      validRows.map((r) => ({
        rowNumber: r.rowNumber,
        nama: r.nama,
        nip: r.nip,
        pangkat: r.pangkat,
        golongan: r.golongan,
        jabatan: r.jabatan,
      })),
    );
    setIsImporting(false);

    if (!res.success || !res.data) {
      setErrorMsg(res.message || 'Gagal mengimport data pegawai ke database.');
      return;
    }

    const combinedSkipped = [...previewSkipped, ...res.data.skipped].sort(
      (a, b) => a.row - b.row,
    );

    setImportSummary({
      inserted: res.data.inserted,
      skipped: combinedSkipped,
    });
    setExcelRows([]);
    setExcelFileName(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg(null);

    const nama = formData.nama.trim();
    const nip = formData.nip.trim();
    const pangkat = formData.pangkat.trim();
    const golongan = formData.golongan.trim();
    const jabatan = formData.jabatan.trim();

    if (!nama || !nip || !golongan || !pangkat || !jabatan) {
      setErrorMsg('Nama, NIP, Golongan, Pangkat, dan Jabatan wajib diisi.');
      return;
    }

    setIsSubmitting(true);
    const result = await addPegawai({
      nama,
      nip,
      pangkat,
      golongan,
      jabatan,
      role: 'PEGAWAI',
    });
    setIsSubmitting(false);

    if (!result.success) {
      setErrorMsg(result.message || 'Gagal menambahkan data pegawai baru.');
      return;
    }

    setIsSaved(true);
    setTimeout(() => {
      navigate('/super-admin/anggota');
    }, 650);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {/* Header */}
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
          <UserPlus className="h-6 w-6 text-purple-600" />
          Tambah Data Pegawai
        </h1>
        <p className="text-sm text-slate-500">
          Masukkan data pegawai (Nama, NIP, Golongan, Pangkat, dan Jabatan) untuk keperluan penugasan.
        </p>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-3 rounded-2xl bg-rose-50 border border-rose-200 p-4 text-rose-800 animate-in fade-in">
          <AlertCircle className="h-5 w-5 text-rose-600 shrink-0" />
          <span className="text-sm font-semibold">{errorMsg}</span>
        </div>
      )}

      {isSaved && (
        <div className="flex items-center gap-3 rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-emerald-800 animate-in fade-in">
          <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
          <span className="text-sm font-semibold">
            Data pegawai "{formData.nama}" berhasil disimpan!
          </span>
        </div>
      )}

      {importSummary && (() => {
        const duplicateNipRows = importSummary.skipped.filter((s) =>
          s.reason.toLowerCase().includes('duplikat') ||
          s.reason.toLowerCase().includes('tidak boleh sama'),
        );
        const otherSkippedRows = importSummary.skipped.filter(
          (s) => !duplicateNipRows.includes(s),
        );

        return (
          <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-4 animate-in fade-in">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                <span className="text-sm font-bold text-slate-800">
                  Import selesai: {importSummary.inserted.length} berhasil masuk database
                  {duplicateNipRows.length > 0 && `, ${duplicateNipRows.length} NIP kembar`}
                  {otherSkippedRows.length > 0 && `, ${otherSkippedRows.length} sudah terdaftar/dilewati`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => navigate('/super-admin/anggota')}
                className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition cursor-pointer shrink-0 self-start sm:self-auto"
              >
                Lihat Daftar Pegawai
              </button>
            </div>

            {importSummary.inserted.length > 0 && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                  Berhasil Terinput ({importSummary.inserted.length})
                </p>
                <div className="overflow-x-auto rounded-lg border border-emerald-200 bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-emerald-50 text-emerald-800 border-b border-emerald-200">
                      <tr>
                        <th className="px-3 py-2 font-semibold w-12">No</th>
                        <th className="px-3 py-2 font-semibold">Nama</th>
                        <th className="px-3 py-2 font-semibold">NIP</th>
                        <th className="px-3 py-2 font-semibold">Jabatan</th>
                        <th className="px-3 py-2 font-semibold text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-emerald-100">
                      {importSummary.inserted.map((peg, idx) => (
                        <tr key={peg.id} className="hover:bg-emerald-50/40">
                          <td className="px-3 py-2 text-slate-500">{idx + 1}</td>
                          <td className="px-3 py-2 font-semibold text-slate-800">{peg.nama}</td>
                          <td className="px-3 py-2 font-mono text-slate-700">{peg.nip}</td>
                          <td className="px-3 py-2 text-slate-600">{peg.jabatan}</td>
                          <td className="px-3 py-2 text-right">
                            <span className="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                              Berhasil
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {duplicateNipRows.length > 0 && (
              <div className="rounded-xl border border-rose-200 bg-rose-50/80 p-3.5 space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-rose-800">
                  NIP Kembar di File Excel ({duplicateNipRows.length})
                </p>
                <div className="overflow-x-auto rounded-lg border border-rose-200 bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-rose-50 text-rose-800 border-b border-rose-200">
                      <tr>
                        <th className="px-3 py-2 font-semibold w-20">Baris</th>
                        <th className="px-3 py-2 font-semibold">Nama</th>
                        <th className="px-3 py-2 font-semibold">NIP</th>
                        <th className="px-3 py-2 font-semibold">Keterangan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-rose-100">
                      {duplicateNipRows.map((s, idx) => (
                        <tr key={idx} className="bg-rose-50/30">
                          <td className="px-3 py-2 font-semibold text-rose-700">Baris {s.row}</td>
                          <td className="px-3 py-2 font-semibold text-slate-800">{s.nama}</td>
                          <td className="px-3 py-2 font-mono text-rose-700 font-semibold">{s.nip}</td>
                          <td className="px-3 py-2 text-rose-700">{s.reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {otherSkippedRows.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-amber-800">
                  Sudah Terdaftar / Dilewati ({otherSkippedRows.length})
                </p>
                <div className="overflow-x-auto rounded-lg border border-amber-200 bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-amber-50 text-amber-900 border-b border-amber-200">
                      <tr>
                        <th className="px-3 py-2 font-semibold w-20">Baris</th>
                        <th className="px-3 py-2 font-semibold">Nama</th>
                        <th className="px-3 py-2 font-semibold">NIP</th>
                        <th className="px-3 py-2 font-semibold">Keterangan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-amber-100">
                      {otherSkippedRows.map((s, idx) => (
                        <tr key={idx} className="bg-amber-50/20">
                          <td className="px-3 py-2 font-semibold text-amber-800">Baris {s.row}</td>
                          <td className="px-3 py-2 font-medium text-slate-800">{s.nama}</td>
                          <td className="px-3 py-2 font-mono text-slate-700">{s.nip}</td>
                          <td className="px-3 py-2 text-amber-800">{s.reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* Import Excel Section */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800">Import Massal dari Excel</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Unggah file <span className="font-semibold text-slate-700">.xls</span>, <span className="font-semibold text-slate-700">.xlsx</span>, atau <span className="font-semibold text-slate-700">.csv</span> berisi kolom: Nama, NIP, Golongan, Pangkat, dan Jabatan.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                downloadTemplatePegawaiXlsx();
                void apiService.logAuditEvent(
                  'DOWNLOAD_TEMPLATE',
                  'Template import pegawai (.xlsx)',
                );
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" /> Unduh Template (.xlsx)
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xls,.xlsx,.csv,.tsv"
              onChange={handleExcelFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" /> Pilih File Excel
            </button>
          </div>
        </div>

        {excelRows.length > 0 && (
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700">
                Preview File: <span className="text-emerald-700">{excelFileName}</span> ({excelRows.length} baris ditemukan)
              </span>
              <button
                type="button"
                onClick={() => {
                  setExcelRows([]);
                  setExcelFileName(null);
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-rose-600 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" /> Batal
              </button>
            </div>

            <div className="max-h-60 overflow-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Baris</th>
                    <th className="px-3 py-2 font-semibold">Nama</th>
                    <th className="px-3 py-2 font-semibold">NIP</th>
                    <th className="px-3 py-2 font-semibold">Golongan</th>
                    <th className="px-3 py-2 font-semibold">Pangkat</th>
                    <th className="px-3 py-2 font-semibold">Jabatan</th>
                    <th className="px-3 py-2 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {excelRows.map((row) => (
                    <tr key={row.rowNumber} className={row.error ? 'bg-rose-50/60' : ''}>
                      <td className="px-3 py-2 text-slate-500">{row.rowNumber}</td>
                      <td className="px-3 py-2 font-medium text-slate-800">{row.nama || '-'}</td>
                      <td className="px-3 py-2 font-mono text-slate-600">{row.nip || '-'}</td>
                      <td className="px-3 py-2 text-slate-600">{row.golongan || '-'}</td>
                      <td className="px-3 py-2 text-slate-600">{row.pangkat || '-'}</td>
                      <td className="px-3 py-2 text-slate-600">{row.jabatan || '-'}</td>
                      <td className="px-3 py-2">
                        {row.error ? (
                          <span className="text-rose-600 font-semibold">{row.error}</span>
                        ) : (
                          <span className="text-emerald-600 font-semibold">Siap Import</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={isImporting || excelRows.every((r) => Boolean(r.error))}
                onClick={handleImportSubmit}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60 transition cursor-pointer"
              >
                <Save className="h-4 w-4" />
                {isImporting
                  ? 'Mengimport ke Database...'
                  : `Import ${excelRows.filter((r) => !r.error).length} Pegawai ke Database`}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Form */}
      <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-6">
        <div className="grid gap-6 md:grid-cols-2">
          <div className="md:col-span-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
              Nama Lengkap Pegawai Beserta Gelar
            </label>
            <input
              type="text"
              required
              placeholder="Contoh: Dr. H. Bambang Setiawan, M.Ed."
              value={formData.nama}
              onChange={(e) => setFormData({ ...formData, nama: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
              Nomor Induk Pegawai (NIP)
            </label>
            <input
              type="text"
              required
              placeholder="Contoh: 198507112009021002"
              value={formData.nip}
              onChange={(e) => setFormData({ ...formData, nip: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
              Golongan
            </label>
            <input
              type="text"
              required
              placeholder="Contoh: III/c"
              value={formData.golongan}
              onChange={(e) => setFormData({ ...formData, golongan: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
              Pangkat
            </label>
            <input
              type="text"
              required
              placeholder="Contoh: Penata"
              value={formData.pangkat}
              onChange={(e) => setFormData({ ...formData, pangkat: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
              Jabatan / Posisi
            </label>
            <input
              type="text"
              required
              placeholder="Contoh: Pranata Komputer Ahli Muda"
              value={formData.jabatan}
              onChange={(e) => setFormData({ ...formData, jabatan: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
            />
          </div>
        </div>

        {/* Buttons */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
          <button
            type="button"
            onClick={() => navigate('/super-admin/anggota')}
            className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex items-center gap-2 rounded-xl bg-purple-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-purple-700 disabled:opacity-60 transition cursor-pointer"
          >
            <Save className="h-4 w-4" /> {isSubmitting ? 'Menyimpan...' : 'Simpan Pegawai'}
          </button>
        </div>
      </form>
    </div>
  );
};
