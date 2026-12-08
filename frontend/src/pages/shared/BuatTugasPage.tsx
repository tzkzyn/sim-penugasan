import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePenugasan } from '@/context/PenugasanContext';
import { useAuth } from '@/hooks/useAuth';
import { useBuatTugasAutosave } from '@/hooks/useBuatTugasAutosave';
import { useWilayahIndonesia } from '@/hooks/useWilayahIndonesia';
import type {
  AjuanSuratTugas,
  KategoriTemplateSurat,
  UnitKerjaType,
} from '@/types';
import {
  DEFAULT_JAM_MULAI,
  DEFAULT_JAM_SELESAI,
  detectScheduleConflicts,
  getAssignablePegawaiList,
  readFileAsDataUrl,
  resolveKategoriTemplate,
  validateDocumentFile,
} from '@/utils/penugasanHelpers';
import { sendEmailNotification } from '@/utils/emailService';
import { formatLocalTimestamp, getAdminBasePath } from '@/utils/formatter';
import { FileText, FilePlus2, Send, AlertTriangle, RotateCcw, Calendar, MapPin, ClipboardList } from 'lucide-react';
import {
  AdminBuatTugasPreviewColumn,
  AdminPegawaiPickerDropdown,
} from '@/components/admin/AdminBuatTugasSections';
import { SearchableWilayahDropdown } from '@/components/ui/SearchableWilayahDropdown';

const LABEL_CLASS = 'block text-xs font-semibold text-slate-700 mb-1.5';
const INPUT_BASE_CLASS =
  'w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-slate-800 placeholder:text-slate-400 transition-all hover:bg-white hover:border-slate-300 focus:bg-white focus:border-[#5A81FA] focus:ring-2 focus:ring-[#5A81FA]/15 focus:outline-none';
const SUB_INPUT_CLASS =
  'w-full rounded-xl border border-slate-200/90 bg-white px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 transition-all hover:border-slate-300 focus:border-[#5A81FA] focus:ring-2 focus:ring-[#5A81FA]/15 focus:outline-none';
const SECTION_HEADER_CLASS =
  'flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400';

export const BuatTugasPage = () => {
  const navigate = useNavigate();
  const { tasks: allTasks, pegawaiList, createTask } = usePenugasan();
  const { user } = useAuth();
  const basePrefix = getAdminBasePath(user?.role);
  const assignablePegawaiList = useMemo(
    () => getAssignablePegawaiList(pegawaiList),
    [pegawaiList],
  );
  const currentAdmin = user || pegawaiList[0];
  const [isPegawaiDropdownOpen, setIsPegawaiDropdownOpen] = useState(false);
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitTargetStatusRef = useRef<'DRAFT' | 'PERSETUJUAN_PIMPINAN'>('PERSETUJUAN_PIMPINAN');
  const {
    formData,
    setFormData,
    restoredDraft,
    clearAutosaveDraft,
    resetFormToInitial,
  } = useBuatTugasAutosave(allTasks.length, pegawaiList);

  const handleResetDraft = () => {
    resetFormToInitial();
    setFormError('');
  };

  const toggleFormPegawai = (id: string) => {
    setFormData((prev) => {
      const exists = prev.pegawaiIds.includes(id);
      const nextIds = exists
        ? prev.pegawaiIds.filter((item) => item !== id)
        : [...prev.pegawaiIds, id];
      return {
        ...prev,
        pegawaiIds: nextIds,
        kategoriTemplate: resolveKategoriTemplate(nextIds.length),
      };
    });
    setFormError('');
  };

  const previewAssignedPegawai = assignablePegawaiList.filter((p) =>
    formData.pegawaiIds.includes(p.id),
  );
  const resolvedUnitKerja: UnitKerjaType =
    previewAssignedPegawai[0]?.unitKerja || currentAdmin?.unitKerja || formData.unitKerja;
  const formScheduleConflicts = useMemo(
    () =>
      detectScheduleConflicts(
        {
          tanggalMulai: formData.tanggalMulai,
          tanggalSelesai: formData.tanggalSelesai || formData.tanggalMulai,
          jamMulai: formData.jamMulai,
          jamSelesai: formData.jamSelesai,
          pegawaiDitugaskan: previewAssignedPegawai,
        },
        allTasks,
      ),
    [
      formData.tanggalMulai,
      formData.tanggalSelesai,
      formData.jamMulai,
      formData.jamSelesai,
      previewAssignedPegawai,
      allTasks,
    ],
  );
  const { provinces, cities, isWilayahLoading, previewProvinsi, previewKota } =
    useWilayahIndonesia(formData.provinsiId, formData.kotaId, (lat, lng) =>
      setFormData((prev) => ({ ...prev, koordinatLat: lat, koordinatLng: lng })),
    );
  const previewLokasi = [previewKota, previewProvinsi].filter(Boolean).join(', ') || formData.lokasiPenugasan;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setFormError('');
    if (!currentAdmin) {
      setFormError('Data pengaju belum siap. Silakan tunggu sebentar atau muat ulang halaman.');
      return;
    }
    const assignedPegawai = assignablePegawaiList.filter((p) =>
      formData.pegawaiIds.includes(p.id),
    );
    if (assignedPegawai.length === 0) {
      setFormError(
        'Pilih minimal satu pegawai untuk ditugaskan (Super Admin dan Approval terkunci dari penugasan).',
      );
      return;
    }

    if (
      submitTargetStatusRef.current !== 'DRAFT' &&
      provinces.length > 0 &&
      (!formData.provinsiId || !formData.kotaId)
    ) {
      setFormError('Silakan pilih Provinsi dan Kota/Kabupaten domisili penugasan terlebih dahulu.');
      return;
    }

    if (formData.tanggalSelesai < formData.tanggalMulai) {
      setFormError('Tanggal selesai tidak boleh lebih awal dari tanggal mulai.');
      return;
    }

    const effectiveJamMulai = formData.jamMulai || DEFAULT_JAM_MULAI;
    const effectiveJamSelesai = formData.jamSelesai || DEFAULT_JAM_SELESAI;
    if (
      formData.tanggalMulai === formData.tanggalSelesai &&
      effectiveJamSelesai <= effectiveJamMulai
    ) {
      setFormError('Jam selesai harus lebih akhir dari jam mulai pada tanggal yang sama.');
      return;
    }

    if (submitTargetStatusRef.current !== 'DRAFT' && formScheduleConflicts.length > 0) {
      const names = Array.from(new Set(formScheduleConflicts.map((c) => c.pegawai.nama))).join(', ');
      setFormError(
        `Pengajuan ditolak karena bentrok tanggal & jam untuk: ${names}. Silakan ganti personil yang ditugaskan.`,
      );
      return;
    }

    setIsSubmitting(true);
    try {
      let uploadedFileUrl: string | undefined;
      let uploadedFileName: string | undefined;
      if (formData.file) {
        const validationError = validateDocumentFile(formData.file);
        if (validationError) {
          setFormError(validationError);
          return;
        }
        try {
          uploadedFileUrl = await readFileAsDataUrl(formData.file);
          uploadedFileName = formData.file.name;
        } catch (err) {
          setFormError(err instanceof Error ? err.message : 'Gagal membaca berkas unggahan.');
          return;
        }
      }

      const provinsi = provinces.find((item) => item.id === formData.provinsiId)?.name;
      const kota = cities.find((item) => item.id === formData.kotaId)?.name;
      const newId = `st-new-${Date.now()}`;
      const effectiveUnitKerja: UnitKerjaType =
        assignedPegawai[0]?.unitKerja || currentAdmin?.unitKerja || formData.unitKerja;
      const newNomor =
        formData.nomorSurat.trim() ||
        `DRAFT-ST/${effectiveUnitKerja.toUpperCase().replace(/\s+/g, '')}/2026/${String(allTasks.length + 1).padStart(3, '0')}`;

      const newAjuan: AjuanSuratTugas = {
        id: newId,
        nomorSurat: newNomor,
        perihal: formData.perihal,
        pengaju: currentAdmin,
        pegawaiDitugaskan: assignedPegawai,
        unitKerja: effectiveUnitKerja,
        kategoriTemplate: formData.kategoriTemplate,
        tanggalMulai: formData.tanggalMulai,
        tanggalSelesai: formData.tanggalSelesai,
        jamMulai: formData.jamMulai || DEFAULT_JAM_MULAI,
        jamSelesai: formData.jamSelesai || DEFAULT_JAM_SELESAI,
        lokasiPenugasan:
          [kota, provinsi].filter(Boolean).join(', ') ||
          formData.lokasiPenugasan ||
          'Belum ditentukan',
        lokasiSpesifik: formData.lokasiSpesifik,
        koordinat: [formData.koordinatLat, formData.koordinatLng],
        deskripsi: formData.deskripsi,
        dasarSuratDari: formData.dasarSuratDari.trim() || undefined,
        dasarSuratNomor: formData.dasarSuratNomor.trim() || undefined,
        dasarSuratTanggal: formData.dasarSuratTanggal || undefined,
        sumberBiaya: formData.sumberBiaya,
        filePerbaikanUrl: uploadedFileUrl,
        filePerbaikanNama: uploadedFileName,
        dokumenDraftText: formData.docMode === 'editor' && formData.dokumenDraftText ? formData.dokumenDraftText : undefined,
        ttdUserPng: formData.ttdUserPng || undefined,
        ttdUserSignerName: formData.ttdUserSignerName || undefined,
        ttdUserSignedAt: formData.ttdUserSignedAt || undefined,
        status: submitTargetStatusRef.current,
        workflow: [
          {
            stage: 'DRAFT',
            label: 'Pengajuan Surat Tugas',
            actor: currentAdmin.nama,
            tanggal: formatLocalTimestamp(),
            status: 'COMPLETED',
            catatan: 'Surat tugas dibuat dan langsung diajukan ke Pimpinan.',
          },
          {
            stage: 'PERSETUJUAN_PIMPINAN',
            label: 'Persetujuan Pimpinan',
            actor: 'Pimpinan',
            status: 'IN_PROGRESS',
            catatan: 'Menunggu persetujuan pimpinan.',
          },
          {
            stage: 'SURAT_TERBIT',
            label: 'Penerbitan Surat Resmi',
            actor: 'Tata Usaha',
            status: 'PENDING',
          },
        ],
      };

      try {
        await createTask(newAjuan);
        clearAutosaveDraft();
      } catch (err) {
        setFormError(
          err instanceof Error
            ? `${err.message} Isian Anda tetap tersimpan—silakan klik Ajukan lagi.`
            : 'Gagal menyimpan pengajuan. Isian Anda tetap tersimpan—silakan coba lagi.',
        );
        return;
      }

      // Kirim notifikasi email ke semua pegawai yang ditugaskan
      try {
        for (const pegawai of assignedPegawai) {
          await sendEmailNotification({
            to_email: pegawai.email || 'user@example.com',
            to_name: pegawai.nama,
            nomor_surat: newAjuan.nomorSurat,
            perihal: newAjuan.perihal,
            tanggal_mulai: newAjuan.tanggalMulai,
            tanggal_selesai: newAjuan.tanggalSelesai,
            lokasi: newAjuan.lokasiPenugasan,
            pesan_tambahan: newAjuan.deskripsi
          });
        }
      } catch (err) {
        console.error('Failed to send email notifications', err);
      }

      navigate(
        submitTargetStatusRef.current === 'DRAFT'
          ? `${basePrefix}/tugas?tab=draft`
          : `${basePrefix}/tugas/monitoring?status=PROSES`,
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto print:max-w-none print:m-0 print:p-0">
      <div className="no-print flex items-center gap-3 pb-1 print:hidden">
        <div className="w-10 h-10 rounded-2xl bg-[#5A81FA] text-white flex items-center justify-center shadow-sm shadow-[#5A81FA]/25 shrink-0">
          <FilePlus2 className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-lg font-bold text-slate-900 tracking-tight">
            Buat Surat Tugas Baru
          </h1>
          <p className="text-xs text-slate-400">
            Lengkapi formulir di kiri — pratinjau kertas A4 di kanan terisi otomatis dan dapat diedit langsung.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start print:block">
        {/* KOLOM KIRI: FORM INPUT */}
        <div className="no-print lg:col-span-5 rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-[0_6px_24px_-8px_rgba(90,129,250,0.08)] print:hidden">
          <form onSubmit={handleSubmit} className="space-y-5">
            {restoredDraft && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[#5A81FA]/15 bg-[#F5F7FB] px-3.5 py-2.5 text-xs text-slate-700">
                <span className="font-medium">Draft terakhir dipulihkan otomatis.</span>
                <button
                  type="button"
                  onClick={handleResetDraft}
                  className="inline-flex items-center gap-1 font-semibold text-[#5A81FA] hover:underline cursor-pointer shrink-0"
                >
                  <RotateCcw className="w-3 h-3" /> Reset Draft
                </button>
              </div>
            )}

            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800"
              >
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            {/* BAGIAN 1: INFORMASI SURAT & PERSONIL */}
            <div className="space-y-3.5">
              <div className={SECTION_HEADER_CLASS}>
                <FileText className="h-3.5 w-3.5 text-[#5A81FA]" />
                <span>Informasi Surat &amp; Personil</span>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label htmlFor="buat-nomor-surat" className="block text-xs font-semibold text-slate-700">
                    Nomor Surat
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const year = new Date().getFullYear();
                      const unitPrefix = resolvedUnitKerja.toUpperCase().replace(/\s+/g, '');
                      const prefix = `DRAFT-ST/${unitPrefix}/${year}/`;
                      let seq = allTasks.length + 1;
                      let candidate = `${prefix}${String(seq).padStart(3, '0')}`;
                      while (allTasks.some((t) => t.nomorSurat.trim().toLowerCase() === candidate.toLowerCase())) {
                        seq += 1;
                        candidate = `${prefix}${String(seq).padStart(3, '0')}`;
                      }
                      setFormData({ ...formData, nomorSurat: candidate });
                    }}
                    className="rounded-md bg-[#5A81FA]/8 px-2 py-0.5 text-[11px] font-semibold text-[#5A81FA] hover:bg-[#5A81FA]/15 transition-colors cursor-pointer"
                  >
                    Generate Otomatis
                  </button>
                </div>
                <input
                  id="buat-nomor-surat"
                  type="text"
                  required
                  value={formData.nomorSurat}
                  onChange={(e) => setFormData({ ...formData, nomorSurat: e.target.value })}
                  className={`${INPUT_BASE_CLASS} font-mono text-xs font-bold`}
                />
                {formData.nomorSurat.trim() &&
                  allTasks.some(
                    (t) => t.nomorSurat.trim().toLowerCase() === formData.nomorSurat.trim().toLowerCase(),
                  ) && (
                    <p className="mt-1 text-[11px] font-semibold text-amber-700">
                      Nomor surat ini sudah digunakan pada tugas lain. Klik &ldquo;Generate Otomatis&rdquo; atau ubah nomor.
                    </p>
                  )}
              </div>

              <div>
                <label htmlFor="buat-kategori-template" className={LABEL_CLASS}>
                  Kategori Template SPT
                </label>
                <select
                  id="buat-kategori-template"
                  value={formData.kategoriTemplate}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      kategoriTemplate: e.target.value as KategoriTemplateSurat,
                    })
                  }
                  className={`${INPUT_BASE_CLASS} text-xs font-semibold`}
                >
                  <option value="INDIVIDU">Individu (1 Orang)</option>
                  <option value="BERDUA">Berdua (2 Orang)</option>
                  <option value="KELOMPOK">Kelompok (Tim)</option>
                </select>
              </div>

              <div>
                <label htmlFor="buat-perihal" className={LABEL_CLASS}>
                  Perihal Penugasan
                </label>
                <input
                  id="buat-perihal"
                  type="text"
                  required
                  placeholder="Contoh: Pendampingan Monitoring Posko Kesehatan..."
                  value={formData.perihal}
                  onChange={(e) => setFormData({ ...formData, perihal: e.target.value })}
                  className={`${INPUT_BASE_CLASS} text-sm`}
                />
              </div>

              <AdminPegawaiPickerDropdown
                pegawaiList={assignablePegawaiList}
                selectedIds={formData.pegawaiIds}
                allTasks={allTasks}
                tanggalMulai={formData.tanggalMulai}
                tanggalSelesai={formData.tanggalSelesai}
                jamMulai={formData.jamMulai}
                jamSelesai={formData.jamSelesai}
                isOpen={isPegawaiDropdownOpen}
                onToggleOpen={() => setIsPegawaiDropdownOpen((prev) => !prev)}
                onClose={() => setIsPegawaiDropdownOpen(false)}
                onSelectAll={() =>
                  setFormData((prev) => ({
                    ...prev,
                    pegawaiIds: assignablePegawaiList.map((p) => p.id),
                    kategoriTemplate: resolveKategoriTemplate(assignablePegawaiList.length),
                  }))
                }
                onReset={() => setFormData((prev) => ({ ...prev, pegawaiIds: [] }))}
                onTogglePegawai={toggleFormPegawai}
              />
            </div>

            {/* BAGIAN 2: JADWAL & LOKASI */}
            <div className="space-y-3.5 border-t border-slate-100 pt-4">
              <div className={SECTION_HEADER_CLASS}>
                <Calendar className="h-3.5 w-3.5 text-[#5A81FA]" />
                <span>Jadwal &amp; Lokasi Penugasan</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="buat-tgl-mulai" className={LABEL_CLASS}>Tanggal Mulai</label>
                  <input
                    id="buat-tgl-mulai"
                    type="date"
                    required
                    value={formData.tanggalMulai}
                    onChange={(e) => {
                      const nextStart = e.target.value;
                      setFormData((prev) => ({
                        ...prev,
                        tanggalMulai: nextStart,
                        tanggalSelesai:
                          nextStart && prev.tanggalSelesai && nextStart > prev.tanggalSelesai
                            ? nextStart
                            : prev.tanggalSelesai,
                      }));
                    }}
                    className={`${INPUT_BASE_CLASS} text-xs font-medium`}
                  />
                </div>
                <div>
                  <label htmlFor="buat-tgl-selesai" className={LABEL_CLASS}>Tanggal Selesai</label>
                  <input
                    id="buat-tgl-selesai"
                    type="date"
                    required
                    min={formData.tanggalMulai}
                    value={formData.tanggalSelesai}
                    onChange={(e) => setFormData({ ...formData, tanggalSelesai: e.target.value })}
                    className={`${INPUT_BASE_CLASS} text-xs font-medium`}
                  />
                </div>
                <div>
                  <label htmlFor="buat-jam-mulai" className={LABEL_CLASS}>Jam Mulai</label>
                  <input
                    id="buat-jam-mulai"
                    type="time"
                    required
                    value={formData.jamMulai}
                    onChange={(e) => setFormData({ ...formData, jamMulai: e.target.value })}
                    className={`${INPUT_BASE_CLASS} text-xs font-medium`}
                  />
                </div>
                <div>
                  <label htmlFor="buat-jam-selesai" className={LABEL_CLASS}>Jam Selesai</label>
                  <input
                    id="buat-jam-selesai"
                    type="time"
                    required
                    value={formData.jamSelesai}
                    onChange={(e) => setFormData({ ...formData, jamSelesai: e.target.value })}
                    className={`${INPUT_BASE_CLASS} text-xs font-medium`}
                  />
                </div>
              </div>

              {formScheduleConflicts.length > 0 && (
                <div className="rounded-xl border border-rose-300 bg-rose-50 p-3 space-y-1 text-xs text-rose-800">
                  <p className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
                    Bentrok Tanggal &amp; Jam — Harus Ganti Orangnya
                  </p>
                  <ul className="list-disc list-inside text-[11px] space-y-0.5">
                    {formScheduleConflicts.map((c, idx) => (
                      <li key={`${c.pegawai.id}-${c.conflictingTask.id}-${idx}`}>
                        <strong>{c.pegawai.nama}</strong> bentrok dengan{' '}
                        <span className="font-mono font-bold">{c.conflictingTask.nomorSurat}</span> ({c.overlapStartDate} s/d {c.overlapEndDate}, {c.conflictTimeRange})
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div>
                <label className={LABEL_CLASS}>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" />
                    Domisili Lokasi Penugasan
                  </span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <SearchableWilayahDropdown
                    options={provinces}
                    value={formData.provinsiId}
                    onChange={(nextProvinsiId) => {
                      setFormError('');
                      setFormData({ ...formData, provinsiId: nextProvinsiId, kotaId: '' });
                    }}
                    placeholder={provinces.length === 0 ? 'Memuat Provinsi...' : 'Pilih Provinsi'}
                    searchPlaceholder="Ketik nama provinsi..."
                    emptyMessage="Provinsi tidak ditemukan."
                    disabled={provinces.length === 0}
                  />
                  <SearchableWilayahDropdown
                    options={cities}
                    value={formData.kotaId}
                    onChange={(nextKotaId) => {
                      setFormError('');
                      setFormData({ ...formData, kotaId: nextKotaId });
                    }}
                    placeholder={!formData.provinsiId ? 'Pilih Provinsi dahulu' : 'Pilih Kota/Kabupaten'}
                    searchPlaceholder="Ketik kota atau kabupaten..."
                    emptyMessage="Kota/Kabupaten tidak ditemukan."
                    disabled={!formData.provinsiId}
                    isLoading={isWilayahLoading}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="buat-lokasi-spesifik" className={LABEL_CLASS}>Lokasi Penugasan Spesifik</label>
                <input
                  id="buat-lokasi-spesifik"
                  type="text"
                  required
                  placeholder="Contoh: Kantor, lembaga, atau sekolah tujuan"
                  value={formData.lokasiSpesifik}
                  onChange={(e) => setFormData({ ...formData, lokasiSpesifik: e.target.value })}
                  className={`${INPUT_BASE_CLASS} text-sm`}
                />
              </div>
            </div>

            {/* BAGIAN 3: DASAR SURAT, PEMBIAYAAN & URAIAN */}
            <div className="space-y-3.5 border-t border-slate-100 pt-4">
              <div className={SECTION_HEADER_CLASS}>
                <ClipboardList className="h-3.5 w-3.5 text-[#5A81FA]" />
                <span>Dasar Surat, Pembiayaan &amp; Uraian</span>
              </div>

              <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 space-y-3">
                <p className="text-xs font-bold text-slate-700">Dasar Surat &amp; Pembiayaan (Sesuai Template)</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="buat-dasar-dari" className="block text-[11px] font-semibold text-slate-600 mb-1">Dasar Surat Dari</label>
                    <input
                      id="buat-dasar-dari"
                      type="text"
                      placeholder="Contoh: Kepala BBPPMPV BMTI"
                      value={formData.dasarSuratDari}
                      onChange={(e) => setFormData({ ...formData, dasarSuratDari: e.target.value })}
                      className={SUB_INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label htmlFor="buat-dasar-nomor" className="block text-[11px] font-semibold text-slate-600 mb-1">Nomor Dasar Surat</label>
                    <input
                      id="buat-dasar-nomor"
                      type="text"
                      placeholder="Contoh: 1234/B7.2/KP/2026"
                      value={formData.dasarSuratNomor}
                      onChange={(e) => setFormData({ ...formData, dasarSuratNomor: e.target.value })}
                      className={SUB_INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label htmlFor="buat-dasar-tgl" className="block text-[11px] font-semibold text-slate-600 mb-1">Tanggal Dasar Surat</label>
                    <input
                      id="buat-dasar-tgl"
                      type="date"
                      value={formData.dasarSuratTanggal}
                      onChange={(e) => setFormData({ ...formData, dasarSuratTanggal: e.target.value })}
                      className={SUB_INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label htmlFor="buat-sumber-biaya" className="block text-[11px] font-semibold text-slate-600 mb-1">Sumber Biaya</label>
                    <select
                      id="buat-sumber-biaya"
                      value={formData.sumberBiaya}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          sumberBiaya: e.target.value as 'PENYELENGGARA' | 'DIPA' | 'LAINNYA',
                        })
                      }
                      className={SUB_INPUT_CLASS}
                    >
                      <option value="PENYELENGGARA">Penyelenggara</option>
                      <option value="DIPA">DIPA BBPPMPV BMTI</option>
                      <option value="LAINNYA">Lainnya</option>
                    </select>
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="buat-deskripsi" className={LABEL_CLASS}>Deskripsi Tugas</label>
                <textarea
                  id="buat-deskripsi"
                  rows={3}
                  placeholder="Penjelasan rinci mengenai agenda dan uraian tugas..."
                  value={formData.deskripsi}
                  onChange={(e) => setFormData({ ...formData, deskripsi: e.target.value })}
                  className={`${INPUT_BASE_CLASS} text-sm leading-relaxed resize-y`}
                />
              </div>
            </div>

            {/* BAGIAN 4: PILIHAN METODE DOKUMEN */}
            <div className="space-y-2.5 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-[#5A81FA]" />
                  Metode Dokumen Surat
                </label>
                <div className="inline-flex rounded-xl border border-slate-200/80 bg-white p-0.5 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, docMode: 'editor' })}
                    className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                      formData.docMode === 'editor'
                        ? 'bg-[#5A81FA] text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Lembar Kertas A4
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, docMode: 'upload' })}
                    className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                      formData.docMode === 'upload'
                        ? 'bg-[#5A81FA] text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Unggah File
                  </button>
                </div>
              </div>

              {formData.docMode === 'editor' ? (
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  Gunakan lembar kerja <strong>Kertas A4 di sebelah kanan</strong> untuk menyusun, mengedit teks/format ala Microsoft Word, mengunduh file <code>.doc</code>, atau mencetaknya langsung.
                </p>
              ) : (
                <div className="mt-1 flex justify-center px-4 pt-4 pb-5 border-2 border-slate-300 border-dashed rounded-xl bg-white hover:border-[#5A81FA]/40 hover:bg-slate-50/60 transition-colors">
                  <div className="space-y-1.5 text-center">
                    <FileText className="mx-auto h-8 w-8 text-slate-400" />
                    <div className="flex text-xs text-slate-600 justify-center">
                      <label className="relative cursor-pointer bg-transparent rounded-md font-semibold text-[#5A81FA] hover:underline">
                        <span>Pilih file</span>
                        <input
                          type="file"
                          className="sr-only"
                          accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                          onChange={(e) => setFormData({ ...formData, file: e.target.files?.[0] || null })}
                        />
                      </label>
                      <p className="pl-1">atau seret berkas ke sini</p>
                    </div>
                    <p className="text-[11px] text-slate-500">PDF, Word (.doc, .docx) — Maks 10MB</p>
                    {formData.file && (
                      <p className="text-xs font-bold text-emerald-600 mt-1">
                        Terpilih: {formData.file.name}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="pt-4 flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-100">
              <button
                type="button"
                onClick={() => navigate(`${basePrefix}/arsip`)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs font-bold transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={formScheduleConflicts.length > 0 || isSubmitting}
                onClick={() => {
                  submitTargetStatusRef.current = 'PERSETUJUAN_PIMPINAN';
                }}
                className={`flex items-center gap-2 px-5 py-2.5 text-xs font-bold rounded-xl shadow-md transition-all ${
                  formScheduleConflicts.length > 0 || isSubmitting
                    ? 'bg-rose-200 text-rose-700 cursor-not-allowed shadow-none'
                    : 'bg-[#5A81FA] hover:bg-[#466BE0] text-white shadow-[#5A81FA]/25 cursor-pointer'
                }`}
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  {isSubmitting
                    ? 'Mengirim...'
                    : formScheduleConflicts.length > 0
                      ? 'Ditolak (Ganti Orang Bentrok)'
                      : 'Kirim ke Pimpinan'}
                </span>
              </button>
            </div>
          </form>
        </div>

        {/* KOLOM KANAN: LEMBAR KERJA KERTAS A4 HIDUP ALA WORD */}
        <AdminBuatTugasPreviewColumn
          docMode={formData.docMode}
          file={formData.file}
          nomorSurat={formData.nomorSurat}
          perihal={formData.perihal}
          unitKerja={resolvedUnitKerja}
          kategoriTemplate={formData.kategoriTemplate}
          tanggalMulai={formData.tanggalMulai}
          tanggalSelesai={formData.tanggalSelesai}
          jamMulai={formData.jamMulai}
          jamSelesai={formData.jamSelesai}
          previewLokasi={previewLokasi}
          lokasiSpesifik={formData.lokasiSpesifik}
          deskripsi={formData.deskripsi}
          dasarSuratDari={formData.dasarSuratDari}
          dasarSuratNomor={formData.dasarSuratNomor}
          dasarSuratTanggal={formData.dasarSuratTanggal}
          sumberBiaya={formData.sumberBiaya}
          currentAdmin={currentAdmin}
          previewAssignedPegawai={previewAssignedPegawai}
          fallbackPegawai={assignablePegawaiList[0]}
          ttdUserPng={formData.ttdUserPng}
          ttdUserSignerName={formData.ttdUserSignerName}
          ttdUserSignedAt={formData.ttdUserSignedAt}
          onChangeHtml={(html) => setFormData((prev) => ({ ...prev, dokumenDraftText: html }))}
          onSwitchToEditor={() => setFormData({ ...formData, docMode: 'editor' })}
        />
      </div>
    </div>
  );
};
