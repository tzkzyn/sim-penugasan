import { useMemo, useState, type FormEvent } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { usePenugasan } from '@/context/PenugasanContext';
import { useWilayahIndonesia } from '@/hooks/useWilayahIndonesia';
import { SearchableWilayahDropdown } from '@/components/ui/SearchableWilayahDropdown';
import type { AjuanSuratTugas, Pegawai } from '@/types';
import {
  DEFAULT_JAM_MULAI,
  DEFAULT_JAM_SELESAI,
  buildUniqueNomorSurat,
  detectScheduleConflicts,
  getAssignablePegawaiList,
  getPegawaiDinasStats,
  readFileAsDataUrl,
  validateDocumentFile,
} from '@/utils/penugasanHelpers';
import {
  AlertTriangle,
  Calendar,
  Check,
  FileUp,
  MapPin,
  Search,
  UserCheck,
  X,
} from 'lucide-react';

interface InputPenugasanManualModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (created: AjuanSuratTugas) => void;
  initialPegawaiIds?: string[];
  initialTanggalMulai?: string;
  initialTanggalSelesai?: string;
  initialJamMulai?: string;
  initialJamSelesai?: string;
}

const toLocalIsoToday = (): string => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const InputPenugasanManualModal = ({
  isOpen,
  onClose,
  onSuccess,
  initialPegawaiIds,
  initialTanggalMulai,
  initialTanggalSelesai,
  initialJamMulai,
  initialJamSelesai,
}: InputPenugasanManualModalProps) => {
  const { user } = useAuth();
  const { tasks, pegawaiList, createTask } = usePenugasan();

  const todayIso = useMemo(() => toLocalIsoToday(), []);
  const [perihal, setPerihal] = useState('');
  const [tanggalMulai, setTanggalMulai] = useState(todayIso);
  const [tanggalSelesai, setTanggalSelesai] = useState(todayIso);
  const [jamMulai, setJamMulai] = useState(DEFAULT_JAM_MULAI);
  const [jamSelesai, setJamSelesai] = useState(DEFAULT_JAM_SELESAI);
  const [provinsiId, setProvinsiId] = useState('');
  const [kotaId, setKotaId] = useState('');
  const [lokasiSpesifik, setLokasiSpesifik] = useState('');
  const [koordinat, setKoordinat] = useState<[number, number]>([-6.9147, 107.6098]);
  const [sumberBiaya, setSumberBiaya] = useState('');
  const [deskripsi, setDeskripsi] = useState('');
  const [selectedPegawaiIds, setSelectedPegawaiIds] = useState<string[]>([]);
  const [pegawaiSearch, setPegawaiSearch] = useState('');
  const [fileDraftUrl, setFileDraftUrl] = useState<string | undefined>(undefined);
  const [fileDraftNama, setFileDraftNama] = useState<string | undefined>(undefined);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { provinces, cities, isWilayahLoading } = useWilayahIndonesia(
    provinsiId,
    kotaId,
    (lat, lng) => setKoordinat([lat, lng]),
  );

  const prefillSignature = [
    isOpen,
    initialPegawaiIds?.join(',') ?? '',
    initialTanggalMulai ?? '',
    initialTanggalSelesai ?? '',
    initialJamMulai ?? '',
    initialJamSelesai ?? '',
  ].join('|');
  const [appliedPrefillSignature, setAppliedPrefillSignature] = useState('');

  if (appliedPrefillSignature !== prefillSignature) {
    setAppliedPrefillSignature(prefillSignature);
    if (isOpen) {
      if (initialPegawaiIds && initialPegawaiIds.length > 0) {
        setSelectedPegawaiIds(initialPegawaiIds);
      }
      if (initialTanggalMulai) {
        setTanggalMulai(initialTanggalMulai);
      }
      if (initialTanggalSelesai) {
        setTanggalSelesai(initialTanggalSelesai);
      }
      if (initialJamMulai) {
        setJamMulai(initialJamMulai);
      }
      if (initialJamSelesai) {
        setJamSelesai(initialJamSelesai);
      }
      setErrorMsg(null);
    }
  }

  const assignablePegawai = useMemo(
    () =>
      getAssignablePegawaiList(pegawaiList).sort((a, b) =>
        a.nama.localeCompare(b.nama, 'id'),
      ),
    [pegawaiList],
  );

  const filteredPegawai = useMemo(() => {
    const q = pegawaiSearch.trim().toLowerCase();
    if (!q) return assignablePegawai;
    return assignablePegawai.filter(
      (p) =>
        p.nama.toLowerCase().includes(q) ||
        (p.nip || '').toLowerCase().includes(q) ||
        (p.unitKerja || '').toLowerCase().includes(q) ||
        (p.jabatan || '').toLowerCase().includes(q),
    );
  }, [assignablePegawai, pegawaiSearch]);

  const selectedPegawai = useMemo(
    () => assignablePegawai.filter((p) => selectedPegawaiIds.includes(p.id)),
    [assignablePegawai, selectedPegawaiIds],
  );

  const scheduleConflicts = useMemo(
    () =>
      detectScheduleConflicts(
        {
          tanggalMulai,
          tanggalSelesai: tanggalSelesai || tanggalMulai,
          jamMulai,
          jamSelesai,
          pegawaiDitugaskan: selectedPegawai,
        },
        tasks,
      ),
    [tanggalMulai, tanggalSelesai, jamMulai, jamSelesai, selectedPegawai, tasks],
  );

  if (!isOpen) return null;

  const togglePegawai = (id: string) => {
    setSelectedPegawaiIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
    setErrorMsg(null);
  };

  const handleFileChange = async (file: File | null) => {
    if (!file) {
      setFileDraftUrl(undefined);
      setFileDraftNama(undefined);
      return;
    }
    const validationErr = validateDocumentFile(file);
    if (validationErr) {
      setErrorMsg(validationErr);
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setFileDraftUrl(dataUrl);
      setFileDraftNama(file.name);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membaca berkas surat.');
    }
  };

  const resetForm = () => {
    setPerihal('');
    setTanggalMulai(todayIso);
    setTanggalSelesai(todayIso);
    setJamMulai(DEFAULT_JAM_MULAI);
    setJamSelesai(DEFAULT_JAM_SELESAI);
    setProvinsiId('');
    setKotaId('');
    setLokasiSpesifik('');
    setKoordinat([-6.9147, 107.6098]);
    setSumberBiaya('');
    setDeskripsi('');
    setSelectedPegawaiIds([]);
    setPegawaiSearch('');
    setFileDraftUrl(undefined);
    setFileDraftNama(undefined);
    setErrorMsg(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!perihal.trim()) {
      setErrorMsg('Nama kegiatan / perihal penugasan wajib diisi.');
      return;
    }
    if (!tanggalMulai) {
      setErrorMsg('Tanggal mulai penugasan wajib diisi.');
      return;
    }
    const endDate = tanggalSelesai || tanggalMulai;
    if (endDate < tanggalMulai) {
      setErrorMsg('Tanggal selesai tidak boleh lebih awal dari tanggal mulai.');
      return;
    }
    if (!lokasiSpesifik.trim() && !kotaId && !provinsiId) {
      setErrorMsg('Domisili atau lokasi penugasan spesifik wajib diisi.');
      return;
    }
    if (!sumberBiaya.trim()) {
      setErrorMsg('Pembiayaan wajib diisi.');
      return;
    }
    if (selectedPegawai.length === 0) {
      setErrorMsg('Pilih minimal 1 pegawai yang ditugaskan.');
      return;
    }
    if (scheduleConflicts.length > 0) {
      const conflictSummary = scheduleConflicts
        .map((c) => `${c.pegawai.nama} (${c.conflictingTask.nomorSurat})`)
        .join(', ');
      setErrorMsg(
        `Tidak dapat menyimpan karena terdapat bentrok jadwal untuk: ${conflictSummary}.`,
      );
      return;
    }

    const isSuperAdmin = user?.role === 'SUPER_ADMIN';
    const pengajuPegawai: Pegawai = user
      ? {
          id: user.id,
          nama: user.nama,
          nip: user.nip,
          unitKerja: user.unitKerja,
          jabatan: user.jabatan,
          role: user.role,
        }
      : selectedPegawai[0];

    const effectiveUnitKerja =
      selectedPegawai[0]?.unitKerja || user?.unitKerja || 'RBI';

    const provinsiName = provinces.find((item) => item.id === provinsiId)?.name;
    const kotaName = cities.find((item) => item.id === kotaId)?.name;
    const resolvedLokasiPenugasan =
      [kotaName, provinsiName].filter(Boolean).join(', ') ||
      lokasiSpesifik.trim() ||
      'Belum ditentukan';

    const year = new Date().getFullYear();
    const finalNomor = buildUniqueNomorSurat(
      tasks,
      (sequence) =>
        `MON-ST/${effectiveUnitKerja}/${year}/${String(sequence).padStart(3, '0')}`,
    );

    setIsSubmitting(true);
    try {
      const created = await createTask({
        nomorSurat: finalNomor,
        perihal: perihal.trim(),
        pengaju: pengajuPegawai,
        pegawaiDitugaskan: selectedPegawai,
        unitKerja: effectiveUnitKerja,
        kategoriTemplate:
          selectedPegawai.length === 1
            ? 'INDIVIDU'
            : selectedPegawai.length === 2
              ? 'BERDUA'
              : 'KELOMPOK',
        tanggalMulai,
        tanggalSelesai: endDate,
        jamMulai,
        jamSelesai,
        lokasiPenugasan: resolvedLokasiPenugasan,
        lokasiSpesifik: lokasiSpesifik.trim() || undefined,
        koordinat,
        sumberBiaya: sumberBiaya.trim(),
        deskripsi:
          deskripsi.trim() ||
          'Dicatat melalui input penugasan manual (monitoring / surat eksternal SINDE).',
        fileDraftUrl,
        fileDraftNama,
        isExternalSinde: true,
        status: isSuperAdmin ? 'SURAT_TERBIT' : 'PERSETUJUAN_PIMPINAN',
      });
      resetForm();
      onSuccess?.(created);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan penugasan manual.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-3 sm:p-5">
      <div className="relative w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-3xl bg-white shadow-2xl border border-slate-100">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-slate-100 bg-white/95 backdrop-blur-xs px-6 py-4 rounded-t-3xl">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
              Input Penugasan &amp; Berkas Surat Manual
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Catat penugasan pegawai &amp; unggah berkas surat (termasuk surat dari SINDE) sambil memantau beban tugas dan bentrokan jadwal.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {errorMsg && (
            <div className="flex items-start gap-2.5 rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-700">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <p className="font-medium">{errorMsg}</p>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Pembiayaan <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={sumberBiaya}
              onChange={(e) => setSumberBiaya(e.target.value)}
              placeholder="Contoh: DIPA BBGP DIY / Penyelenggara / Mandiri"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/30"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Nama Kegiatan / Perihal <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={perihal}
              onChange={(e) => setPerihal(e.target.value)}
              placeholder="Contoh: Pendampingan Workshop Implementasi Kurikulum Merdeka"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/30"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5 text-[#5A81FA]" />
                  Tanggal Mulai <span className="text-rose-500">*</span>
                </span>
              </label>
              <input
                type="date"
                required
                value={tanggalMulai}
                onChange={(e) => {
                  setTanggalMulai(e.target.value);
                  if (!tanggalSelesai || tanggalSelesai < e.target.value) {
                    setTanggalSelesai(e.target.value);
                  }
                }}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/30"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Tanggal Selesai <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                required
                min={tanggalMulai}
                value={tanggalSelesai}
                onChange={(e) => setTanggalSelesai(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/30"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Jam Mulai</label>
              <input
                type="time"
                value={jamMulai}
                onChange={(e) => setJamMulai(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/30"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Jam Selesai</label>
              <input
                type="time"
                value={jamSelesai}
                onChange={(e) => setJamSelesai(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/30"
              />
            </div>
          </div>

          {/* Domisili Lokasi Penugasan & Lokasi Spesifik */}
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-[#5A81FA]" />
                  Domisili Lokasi Penugasan
                </span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <SearchableWilayahDropdown
                  options={provinces}
                  value={provinsiId}
                  onChange={(nextProvinsiId) => {
                    setProvinsiId(nextProvinsiId);
                    setKotaId('');
                  }}
                  placeholder={provinces.length === 0 ? 'Memuat Provinsi...' : 'Pilih Provinsi'}
                  searchPlaceholder="Ketik nama provinsi..."
                  emptyMessage="Provinsi tidak ditemukan."
                  disabled={provinces.length === 0}
                />
                <SearchableWilayahDropdown
                  options={cities}
                  value={kotaId}
                  onChange={(nextKotaId) => setKotaId(nextKotaId)}
                  placeholder={!provinsiId ? 'Pilih Provinsi dahulu' : 'Pilih Kota/Kabupaten'}
                  searchPlaceholder="Ketik kota atau kabupaten..."
                  emptyMessage="Kota/Kabupaten tidak ditemukan."
                  disabled={!provinsiId}
                  isLoading={isWilayahLoading}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Lokasi Penugasan Spesifik <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={lokasiSpesifik}
                onChange={(e) => setLokasiSpesifik(e.target.value)}
                placeholder="Contoh: Kantor, lembaga, hotel, atau sekolah tujuan"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/30"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Berkas Surat Tugas (PDF / DOC / DOCX, maks. 10 MB — opsional)
            </label>
            <label className="flex items-center justify-between gap-3 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-3 text-xs text-slate-600 hover:border-[#5A81FA] hover:bg-blue-50/40 transition cursor-pointer">
              <span className="inline-flex items-center gap-2 min-w-0">
                <FileUp className="h-4 w-4 text-[#5A81FA] shrink-0" />
                <span className="truncate font-medium">
                  {fileDraftNama || 'Klik untuk unggah berkas surat dari SINDE / dokumen eksternal'}
                </span>
              </span>
              {fileDraftNama && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    setFileDraftUrl(undefined);
                    setFileDraftNama(undefined);
                  }}
                  className="text-rose-600 font-semibold hover:underline shrink-0"
                >
                  Hapus
                </button>
              )}
              <input
                type="file"
                accept=".pdf,.doc,.docx"
                className="hidden"
                onChange={(e) => void handleFileChange(e.target.files?.[0] || null)}
              />
            </label>
          </div>

          {/* Pemilihan Pegawai + Cek Beban Tugas & Bentrokan */}
          <div className="rounded-2xl border border-slate-200 p-4 space-y-3 bg-[#F8FAFD]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-xs sm:text-sm font-extrabold text-slate-800 inline-flex items-center gap-1.5">
                  <UserCheck className="h-4 w-4 text-[#5A81FA]" />
                  Pilih Pegawai &amp; Cek Beban Tugas ({selectedPegawai.length} dipilih)
                </h3>
                <p className="text-[11px] text-slate-500">
                  Menampilkan jumlah tugas aktif pada minggu &amp; bulan dari tanggal mulai yang dipilih.
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={pegawaiSearch}
                  onChange={(e) => setPegawaiSearch(e.target.value)}
                  placeholder="Cari nama, NIP, jabatan..."
                  className="w-full rounded-xl border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/25"
                />
              </div>
            </div>

            {scheduleConflicts.length > 0 && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700 space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  Terdeteksi Bentrokan Jadwal!
                </p>
                {scheduleConflicts.map((c, idx) => (
                  <p key={`${c.pegawai.id}-${c.conflictingTask.id}-${idx}`} className="text-[11px]">
                    • <strong>{c.pegawai.nama}</strong> bentrok dengan{' '}
                    <span className="font-mono font-bold">{c.conflictingTask.nomorSurat}</span> (
                    {c.overlapStartDate} s/d {c.overlapEndDate}, {c.conflictTimeRange})
                  </p>
                ))}
              </div>
            )}

            <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
              {filteredPegawai.map((p) => {
                const isSelected = selectedPegawaiIds.includes(p.id);
                const dinasStats = getPegawaiDinasStats(p, tasks, tanggalMulai);
                const isHighLoad = dinasStats.dinasMingguIni >= 2 || dinasStats.dinasBulanIni >= 3;
                const rowConflicts = detectScheduleConflicts(
                  {
                    tanggalMulai,
                    tanggalSelesai: tanggalSelesai || tanggalMulai,
                    jamMulai,
                    jamSelesai,
                    pegawaiDitugaskan: [p],
                  },
                  tasks,
                );
                const hasConflict = rowConflicts.length > 0;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => togglePegawai(p.id)}
                    className={`w-full flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-left transition border cursor-pointer ${
                      hasConflict
                        ? 'bg-rose-50/70 border-rose-200 hover:border-rose-300'
                        : isSelected
                          ? 'bg-blue-50/90 border-[#5A81FA] shadow-xs'
                          : 'bg-white border-slate-200/80 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`h-4 w-4 rounded-md border flex items-center justify-center shrink-0 ${
                          isSelected
                            ? 'bg-[#5A81FA] border-[#5A81FA] text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {isSelected && <Check className="h-3 w-3" />}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">{p.nama}</p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {p.nip || '-'} · {p.jabatan || '-'} · {p.unitKerja || '-'}
                        </p>
                        {hasConflict && (
                          <p className="text-[10px] font-semibold text-rose-600 truncate mt-0.5">
                            Bentrok: {rowConflicts[0].conflictingTask.perihal} (
                            {rowConflicts[0].overlapStartDate}
                            {rowConflicts[0].overlapEndDate !== rowConflicts[0].overlapStartDate
                              ? ` s/d ${rowConflicts[0].overlapEndDate}`
                              : ''}
                            , {rowConflicts[0].conflictTimeRange})
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0 pl-6 sm:pl-0">
                      {hasConflict && (
                        <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                          Bentrok Jadwal
                        </span>
                      )}
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          dinasStats.dinasMingguIni >= 2
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        Minggu ini: {dinasStats.dinasMingguIni}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          isHighLoad
                            ? 'bg-orange-100 text-orange-800'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        Bulan ini: {dinasStats.dinasBulanIni}
                      </span>
                      <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                        Total: {dinasStats.totalDinas}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Catatan Tambahan <span className="font-normal text-slate-400">(opsional)</span>
            </label>
            <textarea
              rows={2}
              value={deskripsi}
              onChange={(e) => setDeskripsi(e.target.value)}
              placeholder="Misal: Surat tugas diterbitkan melalui aplikasi SINDE Kementerian..."
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#5A81FA]/30"
            />
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2.5 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting || scheduleConflicts.length > 0}
              className="rounded-xl px-5 py-2.5 text-xs font-bold text-white bg-[#5A81FA] hover:bg-[#4970EB] disabled:opacity-50 disabled:cursor-not-allowed transition shadow-sm cursor-pointer"
            >
              {isSubmitting ? 'Menyimpan...' : 'Simpan Penugasan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
