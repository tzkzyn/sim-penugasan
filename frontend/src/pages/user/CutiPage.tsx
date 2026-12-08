import { useState, useMemo, useEffect } from 'react';
import {
  CheckCircle2,
  FilePlus2,
  Send,
  Calendar,
  Clock,
  UploadCloud,
  FileText,
  AlertCircle,
  XCircle,
  UserCheck,
  Eye,
  X,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { usePengajuanCuti } from '@/hooks/usePengajuanCuti';
import {
  formatDate as formatTanggal,
  formatLaunchDateTime,
  formatShortDate,
  parseTimestampWithTime,
  toIsoDateString as tanggalHariIni,
} from '@/utils/formatter';
import {
  MAX_UPLOAD_FILE_BYTES,
  readFileAsDataUrl,
} from '@/utils/penugasanHelpers';
import type { JenisPengajuanCuti, PengajuanCuti } from '@/types';

type JenisPengajuan = JenisPengajuanCuti;

export const CutiPage = () => {
  const { user } = useAuth();
  const { cutiList: pengajuan, createCuti } = usePengajuanCuti();
  const [jenis, setJenis] = useState<JenisPengajuan>('CUTI');
  const [tanggalMulai, setTanggalMulai] = useState('');
  const [tanggalSelesai, setTanggalSelesai] = useState('');
  const [alasan, setAlasan] = useState('');
  const [lampiranNama, setLampiranNama] = useState<string>('');
  const [lampiranFileUrl, setLampiranFileUrl] = useState<string | null>(null);
  const [lampiranDataUrl, setLampiranDataUrl] = useState<string>('');
  const [lampiranMime, setLampiranMime] = useState<string>('');
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  const [pesan, setPesan] = useState('');
  const [errorPesan, setErrorPesan] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const hariIni = tanggalHariIni();
  const isFormComplete = Boolean(tanggalMulai && tanggalSelesai && alasan.trim().length > 0);

  useEffect(() => {
    return () => {
      if (lampiranFileUrl) {
        URL.revokeObjectURL(lampiranFileUrl);
      }
    };
  }, [lampiranFileUrl]);

  const myPengajuan = useMemo(() => {
    if (!user) return [];
    const currentNip = (user.nip || '').trim();
    const currentNama = (user.nama || '').trim().toLowerCase();
    return pengajuan.filter((item) => {
      if (currentNip && currentNip !== '-' && item.nip.trim() === currentNip) return true;
      return Boolean(currentNama && item.nama.trim().toLowerCase() === currentNama);
    });
  }, [pengajuan, user]);

  const cutiStats = useMemo(() => {
    const menunggu = myPengajuan.filter((item) => item.status === 'MENUNGGU').length;
    const disetujui = myPengajuan.filter((item) => item.status === 'DISETUJUI').length;
    return { total: myPengajuan.length, menunggu, disetujui };
  }, [myPengajuan]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_UPLOAD_FILE_BYTES) {
      setErrorPesan('Ukuran file lampiran maksimal 10MB.');
      e.target.value = '';
      return;
    }
    setErrorPesan('');
    if (lampiranFileUrl) {
      URL.revokeObjectURL(lampiranFileUrl);
    }
    setLampiranNama(file.name);
    setLampiranMime(file.type || '');
    setLampiranFileUrl(URL.createObjectURL(file));
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setLampiranDataUrl(dataUrl);
    } catch {
      setErrorPesan('Gagal membaca file lampiran.');
    }
  };

  const handleClearFile = () => {
    if (lampiranFileUrl) {
      URL.revokeObjectURL(lampiranFileUrl);
    }
    setLampiranNama('');
    setLampiranMime('');
    setLampiranDataUrl('');
    setLampiranFileUrl(null);
    setIsPreviewOpen(false);
  };

  const kirimPengajuan = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;
    setPesan('');
    setErrorPesan('');

    if (tanggalMulai < hariIni || tanggalSelesai < hariIni) {
      setErrorPesan('Tanggal permohonan tidak boleh menggunakan tanggal yang sudah lewat.');
      return;
    }
    if (tanggalSelesai < tanggalMulai) {
      setErrorPesan('Tanggal selesai tidak boleh lebih awal dari tanggal mulai.');
      return;
    }
    if (!alasan.trim()) {
      setErrorPesan('Harap isi alasan permohonan secara lengkap.');
      return;
    }

    const tglSekarang = formatShortDate(hariIni);

    const itemBaru: PengajuanCuti = {
      id: `cuti-${Date.now()}`,
      nama: user?.nama || 'Pegawai Pelaksana',
      nip: user?.nip || '199204152015032001',
      unitKerja: user?.unitKerja || 'RBI',
      jabatan: user?.jabatan || 'Staf Pelaksana',
      jenis,
      mulai: tanggalMulai,
      selesai: tanggalSelesai,
      alasan: alasan.trim(),
      dokumenLampiran: lampiranNama || undefined,
      dokumenLampiranUrl: lampiranDataUrl || undefined,
      status: 'MENUNGGU',
      tanggalPengajuan: tglSekarang,
    };

    setIsSubmitting(true);
    const res = await createCuti(itemBaru);
    setIsSubmitting(false);
    if (!res.success) {
      setErrorPesan(res.message || 'Gagal mengirim permohonan ke server.');
      return;
    }

    setTanggalMulai('');
    setTanggalSelesai('');
    setAlasan('');
    handleClearFile();
    const jenisLabel =
      jenis === 'CUTI'
        ? 'Cuti'
        : jenis === 'DINAS_LUAR'
          ? 'Izin Dinas Luar'
          : 'Izin';
    setPesan(`Permohonan ${jenisLabel} berhasil dikirim ke atasan. Mohon menunggu proses ACC verifikasi.`);
  };

  return (
    <div className="max-w-[1400px] mx-auto space-y-6">
      {/* Header Banner */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-2xl bg-[#5A81FA] text-white flex items-center justify-center shadow-sm shadow-[#5A81FA]/25 shrink-0">
          <Calendar className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-lg font-bold text-slate-900 tracking-tight">Pengajuan Izin &amp; Cuti Pegawai</h1>
          <p className="text-xs text-slate-400">
            Kirim permohonan izin tidak masuk, sakit, atau cuti tahunan ke atasan dan pantau status persetujuannya.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Form Pengajuan */}
        <section className="xl:col-span-7 rounded-3xl bg-white p-6 sm:p-7 shadow-[0_6px_24px_-8px_rgba(90,129,250,0.08)]">
          <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#5A81FA]/10 text-[#5A81FA]">
              <FilePlus2 className="h-4 w-4" />
            </span>
            <h2 className="text-base font-bold text-slate-900">Form Permohonan Izin / Cuti</h2>
          </div>

          <form onSubmit={kirimPengajuan} className="mt-5 space-y-5">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                Jenis Pengajuan
              </label>
              <select
                value={jenis}
                onChange={(e) => setJenis(e.target.value as JenisPengajuan)}
                className="w-full rounded-2xl bg-[#F5F7FB] px-4 py-3 text-sm font-medium text-slate-700 outline-none focus:bg-white focus:ring-2 focus:ring-[#5A81FA]/25 transition cursor-pointer"
              >
                <option value="CUTI">Cuti Tahunan (Hak 12 Hari Kerja)</option>
                <option value="IZIN">Izin Keperluan Mendesak / Kepentingan Pribadi</option>
                <option value="SAKIT">Izin Sakit (Disertai Surat Keterangan Dokter)</option>
                <option value="DINAS_LUAR">Izin Dinas Luar / Tugas Lapangan</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Tanggal Mulai
                </label>
                <input
                  required
                  type="date"
                  min={hariIni}
                  value={tanggalMulai}
                  onChange={(e) => setTanggalMulai(e.target.value)}
                  className="w-full rounded-2xl bg-[#F5F7FB] px-4 py-3 text-sm text-slate-700 outline-none focus:bg-white focus:ring-2 focus:ring-[#5A81FA]/25 transition cursor-pointer"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Tanggal Selesai
                </label>
                <input
                  required
                  type="date"
                  min={tanggalMulai || hariIni}
                  value={tanggalSelesai}
                  onChange={(e) => setTanggalSelesai(e.target.value)}
                  className="w-full rounded-2xl bg-[#F5F7FB] px-4 py-3 text-sm text-slate-700 outline-none focus:bg-white focus:ring-2 focus:ring-[#5A81FA]/25 transition cursor-pointer"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                Alasan &amp; Uraian Keterangan
              </label>
              <textarea
                required
                rows={3}
                value={alasan}
                onChange={(e) => setAlasan(e.target.value)}
                placeholder="Tuliskan secara jelas keperluan izin atau cuti Anda..."
                className="w-full rounded-2xl bg-[#F5F7FB] px-4 py-3 text-sm text-slate-700 placeholder:text-slate-400 outline-none focus:bg-white focus:ring-2 focus:ring-[#5A81FA]/25 transition"
              />
            </div>

            {/* Unggah Dokumen Lampiran */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                Dokumen Pendukung / Surat Keterangan (Opsional)
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#F5F7FB] rounded-2xl text-xs font-semibold text-slate-700 hover:bg-[#5A81FA]/10 hover:text-[#5A81FA] cursor-pointer transition">
                  <UploadCloud className="w-4 h-4 text-[#5A81FA]" />
                  <span>{lampiranNama ? 'Ganti File' : 'Pilih File (PDF/JPG)'}</span>
                  <input
                    type="file"
                    className="hidden"
                    accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                    onChange={handleFileUpload}
                  />
                </label>
                {lampiranNama ? (
                  <div className="inline-flex items-center gap-1.5 rounded-2xl bg-[#5A81FA]/10 px-3 py-2 text-xs font-semibold text-[#5A81FA]">
                    <button
                      type="button"
                      onClick={() => setIsPreviewOpen(true)}
                      className="inline-flex items-center gap-1.5 hover:underline cursor-pointer"
                      title="Klik untuk melihat file"
                    >
                      <FileText className="w-3.5 h-3.5 shrink-0" />
                      <span className="max-w-[200px] truncate">{lampiranNama}</span>
                      <Eye className="w-3.5 h-3.5 shrink-0 opacity-75" />
                    </button>
                    <button
                      type="button"
                      onClick={handleClearFile}
                      aria-label="Hapus lampiran"
                      className="ml-1 rounded-full p-0.5 text-[#5A81FA]/60 hover:bg-white hover:text-rose-600 transition cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <span className="text-xs text-slate-400">Belum ada file dipilih</span>
                )}
              </div>
            </div>

            {errorPesan && (
              <div className="flex items-center gap-2 rounded-2xl bg-rose-50 border border-rose-200 p-3 text-xs font-medium text-rose-800">
                <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
                <span>{errorPesan}</span>
              </div>
            )}

            {pesan && (
              <div className="flex items-center gap-2 rounded-2xl bg-emerald-50 border border-emerald-200 p-3 text-xs font-medium text-emerald-800">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>{pesan}</span>
              </div>
            )}

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={!isFormComplete || isSubmitting}
                className={`inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-xs font-bold transition ${
                  isFormComplete && !isSubmitting
                    ? 'bg-[#5A81FA] text-white shadow-[0_10px_24px_-8px_rgba(90,129,250,0.5)] hover:bg-[#466BE0] cursor-pointer'
                    : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                }`}
              >
                <Send className="h-4 w-4" /> {isSubmitting ? 'Mengirim...' : 'Kirim Permohonan ke Atasan'}
              </button>
            </div>
          </form>
        </section>

        {/* Kolom Kanan: Ringkasan Deep Indigo + Riwayat */}
        <div className="xl:col-span-5 space-y-5">
          <div className="rounded-3xl bg-[#2C3D8F] p-6 text-white shadow-[0_14px_30px_-10px_rgba(44,61,143,0.45)] space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center rounded-full bg-[#5A81FA] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white shadow-xs">
                Ringkasan Permohonan
              </span>
              <span className="text-[11px] font-semibold text-[#F2F5FF]">Hak Cuti: 12 Hari/Thn</span>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-2xl bg-white/10 border border-white/15 p-3">
                <p className="text-[10px] text-[#F2F5FF]">Total</p>
                <p className="text-xl font-extrabold text-white mt-1">{cutiStats.total}</p>
              </div>
              <div className="rounded-2xl bg-white/10 border border-white/15 p-3">
                <p className="text-[10px] text-[#F2F5FF]">Menunggu</p>
                <p className="text-xl font-extrabold text-white mt-1">{cutiStats.menunggu}</p>
              </div>
              <div className="rounded-2xl bg-white/10 border border-white/15 p-3">
                <p className="text-[10px] text-[#F2F5FF]">Disetujui</p>
                <p className="text-xl font-extrabold text-white mt-1">{cutiStats.disetujui}</p>
              </div>
            </div>
          </div>

          <section className="rounded-3xl bg-white p-6 shadow-[0_6px_24px_-8px_rgba(90,129,250,0.08)]">
            <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-base font-bold text-slate-900">Status &amp; Riwayat Permohonan</h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Daftar permohonan dan status verifikasi pimpinan.
                </p>
              </div>
              <span className="rounded-full bg-[#F5F7FB] px-2.5 py-1 text-[11px] font-bold text-[#5A81FA]">
                {myPengajuan.length}
              </span>
            </div>

            <div className="mt-4 space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
              {myPengajuan.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl bg-[#F8FAFD] p-4 space-y-2.5 transition-all hover:bg-slate-100/80"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 text-xs sm:text-sm">
                      {item.jenis === 'CUTI'
                        ? 'Cuti Tahunan'
                        : item.jenis === 'SAKIT'
                        ? 'Izin Sakit'
                        : item.jenis === 'DINAS_LUAR'
                        ? 'Izin Dinas Luar'
                        : 'Izin Tidak Masuk'}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                        item.status === 'DISETUJUI'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : item.status === 'DITOLAK'
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : 'bg-amber-50 text-amber-700 border-amber-200'
                      }`}
                    >
                      {item.status === 'DISETUJUI' && <CheckCircle2 className="w-3 h-3" />}
                      {item.status === 'DITOLAK' && <XCircle className="w-3 h-3" />}
                      {item.status === 'MENUNGGU' && <Clock className="w-3 h-3" />}
                      {item.status}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 text-xs text-slate-500">
                    <Clock className="h-3.5 w-3.5 text-[#5A81FA]" />
                    <span>
                      {formatTanggal(item.mulai)} s/d {formatTanggal(item.selesai)}
                    </span>
                  </div>

                  <p className="text-xs text-slate-700 bg-white px-3 py-2 rounded-xl">
                    "{item.alasan}"
                  </p>

                  {item.dokumenLampiran && (
                    <div className="text-[11px] text-[#5A81FA] font-medium flex items-center gap-1">
                      <FileText className="w-3.5 h-3.5" />
                      <span>Lampiran: {item.dokumenLampiran}</span>
                    </div>
                  )}

                  {/* Feedback dari Atasan */}
                  {(item.disetujuiOleh || item.disetujuiPada) && (
                    <div className="text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/60">
                      <span className="flex items-center gap-1">
                        <UserCheck className={`w-3.5 h-3.5 ${item.status === 'DITOLAK' ? 'text-rose-500' : 'text-emerald-600'}`} />
                        <span>
                          {item.status === 'DITOLAK' ? 'Ditolak oleh:' : 'Diverifikasi oleh:'}{' '}
                          <strong>{item.disetujuiOleh || 'Verifikator'}</strong>
                        </span>
                      </span>
                      {item.disetujuiPada && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500">
                          <Clock className="w-3 h-3 text-[#5A81FA]" />
                          {formatLaunchDateTime(parseTimestampWithTime(item.disetujuiPada)) || item.disetujuiPada}
                        </span>
                      )}
                    </div>
                  )}

                  {item.catatanPenolakan && item.status === 'DITOLAK' && (
                    <div className="text-[11px] text-rose-700 bg-rose-50 p-2 rounded-xl border border-rose-200">
                      <strong>Catatan Penolakan:</strong> {item.catatanPenolakan}
                    </div>
                  )}
                </div>
              ))}

              {myPengajuan.length === 0 && (
                <div className="rounded-2xl bg-[#F8FAFD] p-8 text-center text-xs text-slate-400 space-y-1">
                  <Calendar className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="font-semibold text-slate-600">Belum ada riwayat permohonan</p>
                  <p>Isi form di samping untuk mengirimkan permohonan izin atau cuti baru.</p>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>

      {/* Modal Pratinjau Dokumen Lampiran */}
      {isPreviewOpen && lampiranFileUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-3xl rounded-3xl bg-white p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="h-5 w-5 text-[#5A81FA] shrink-0" />
                <h3 className="text-sm font-bold text-slate-900 truncate">{lampiranNama}</h3>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={lampiranFileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-xl bg-[#F5F7FB] px-3 py-1.5 text-xs font-semibold text-[#5A81FA] hover:bg-[#5A81FA] hover:text-white transition"
                >
                  Buka di Tab Baru
                </a>
                <button
                  type="button"
                  onClick={() => setIsPreviewOpen(false)}
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-[#F5F7FB] hover:text-slate-700 cursor-pointer"
                  aria-label="Tutup pratinjau"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="rounded-2xl bg-[#F8FAFD] overflow-hidden border border-slate-100 flex items-center justify-center min-h-[360px] max-h-[70vh]">
              {lampiranMime.startsWith('image/') ? (
                <img
                  src={lampiranFileUrl}
                  alt={lampiranNama}
                  className="max-h-[68vh] w-auto object-contain"
                />
              ) : lampiranMime === 'application/pdf' || lampiranNama.toLowerCase().endsWith('.pdf') ? (
                <iframe
                  src={lampiranFileUrl}
                  title={lampiranNama}
                  className="w-full h-[65vh] border-0"
                />
              ) : (
                <div className="p-8 text-center space-y-2">
                  <FileText className="h-10 w-10 text-slate-300 mx-auto" />
                  <p className="text-xs font-semibold text-slate-600">
                    Pratinjau langsung tidak tersedia untuk format berkas ini.
                  </p>
                  <a
                    href={lampiranFileUrl}
                    download={lampiranNama}
                    className="inline-block rounded-xl bg-[#5A81FA] px-4 py-2 text-xs font-bold text-white hover:bg-[#466BE0]"
                  >
                    Unduh {lampiranNama}
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
