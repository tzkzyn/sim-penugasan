import { useState, useMemo } from 'react';
import {
  CalendarCheck,
  Check,
  X,
  Calendar,
  Clock,
  AlertCircle,
  Building2,
  CheckCircle2,
  XCircle,
  Search,
  UserCheck,
  Eye,
  Download,
  FileText,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { usePokja } from '@/hooks/usePokja';
import { usePengajuanCuti } from '@/hooks/usePengajuanCuti';
import {
  buildUnitKerjaOptions,
  downloadFileUrl,
} from '@/utils/penugasanHelpers';
import { appendApprovedCutiToPresensi } from '@/hooks/usePresensiStorage';
import {
  formatDate as formatTanggalDisplay,
  formatDateTimeShort,
} from '@/utils/formatter';
import type { PengajuanCuti } from '@/types';

export type PengajuanCutiItem = PengajuanCuti;

export const ApprovalCutiPage = ({ embedded = false }: { embedded?: boolean }) => {
  const { user } = useAuth();
  const isReadOnly = user?.role?.toUpperCase() !== 'APPROVAL';
  const { cutiList: pengajuanList, updateCuti } = usePengajuanCuti();
  const { pokjas } = usePokja();
  const unitOptions = useMemo(
    () => buildUnitKerjaOptions(pokjas, pengajuanList.map((p) => p.unitKerja)),
    [pokjas, pengajuanList],
  );

  const [filterStatus, setFilterStatus] = useState<'ALL' | 'MENUNGGU' | 'DISETUJUI' | 'DITOLAK'>('ALL');
  const [filterUnit, setFilterUnit] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [previewItem, setPreviewItem] = useState<PengajuanCuti | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const handleApprove = async (id: string) => {
    if (isReadOnly) return;
    const targetItem = pengajuanList.find((p) => String(p.id) === String(id));
    if (!targetItem) return;

    const now = formatDateTimeShort();

    const patchPayload: Partial<PengajuanCuti> = {
      status: 'DISETUJUI',
      disetujuiOleh: user?.nama || 'Pimpinan',
      disetujuiPada: now,
      catatanPenolakan: undefined,
    };

    const res = await updateCuti(String(id), patchPayload);
    if (!res.success) {
      setFeedbackMessage({
        type: 'error',
        text: res.message || 'Gagal menyetujui pengajuan.',
      });
      return;
    }

    appendApprovedCutiToPresensi(targetItem, user?.nama || 'Pimpinan');

    setFeedbackMessage({
      type: 'success',
      text: `Pengajuan ${targetItem.jenis} atas nama ${targetItem.nama} BERHASIL DISETUJUI.`,
    });
    setTimeout(() => setFeedbackMessage(null), 4000);
  };

  const handleReject = async (id: string) => {
    if (isReadOnly) return;
    const targetItem = pengajuanList.find((p) => String(p.id) === String(id));
    if (!targetItem) return;

    const alasanTolak = prompt(
      `Masukkan alasan penolakan permohonan ${targetItem.jenis} untuk ${targetItem.nama}:`,
      'Tidak memenuhi syarat ketentuan dinas'
    );

    if (alasanTolak === null) return; // Batal klik Cancel

    const now = formatDateTimeShort();

    const patchPayload: Partial<PengajuanCuti> = {
      status: 'DITOLAK',
      disetujuiOleh: user?.nama || 'Pimpinan',
      disetujuiPada: now,
      catatanPenolakan: alasanTolak.trim() || 'Ditolak oleh atasan.',
    };

    const res = await updateCuti(String(id), patchPayload);
    if (!res.success) {
      setFeedbackMessage({
        type: 'error',
        text: res.message || 'Gagal menolak pengajuan.',
      });
      return;
    }

    setFeedbackMessage({
      type: 'success',
      text: `Pengajuan ${targetItem.jenis} atas nama ${targetItem.nama} telah DITOLAK.`,
    });
    setTimeout(() => setFeedbackMessage(null), 4000);
  };

  const filteredList = useMemo(() => {
    return pengajuanList.filter((item) => {
      const matchesStatus = filterStatus === 'ALL' || item.status === filterStatus;
      const matchesUnit = filterUnit === 'ALL' || item.unitKerja?.toLowerCase() === filterUnit.toLowerCase();
      const matchesSearch =
        item.nama?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.nip?.includes(searchQuery) ||
        item.alasan?.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesStatus && matchesUnit && matchesSearch;
    });
  }, [pengajuanList, filterStatus, filterUnit, searchQuery]);

  const pendingCount = pengajuanList.filter((p) => p.status === 'MENUNGGU').length;
  const approvedCount = pengajuanList.filter((p) => p.status === 'DISETUJUI').length;
  const rejectedCount = pengajuanList.filter((p) => p.status === 'DITOLAK').length;

  return (
    <div className={embedded ? 'space-y-6' : 'space-y-6 max-w-[1400px] mx-auto'}>
      {/* Header Banner */}
      {(!embedded || pendingCount > 0) && (
        <div className={`flex flex-col sm:flex-row sm:items-center gap-4 ${embedded ? 'justify-end' : 'justify-between'}`}>
          {!embedded && (
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#5A81FA] text-white flex items-center justify-center shadow-sm shadow-[#5A81FA]/25 shrink-0">
                <CalendarCheck className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-slate-900 tracking-tight">
                  {isReadOnly ? 'Monitoring Izin & Cuti' : 'Verifikasi & Approval Izin / Cuti'}
                </h1>
                <p className="text-xs text-slate-400">
                  {isReadOnly
                    ? 'Pantau status pengajuan izin, sakit, cuti tahunan, serta dinas luar pegawai. Persetujuan diproses oleh akun Approval.'
                    : 'Tinjau dan proses persetujuan pengajuan izin, sakit, cuti tahunan, serta dinas luar pegawai.'}
                </p>
              </div>
            </div>
          )}

          {pendingCount > 0 && (
            <div className="inline-flex items-center gap-2 px-4 py-2 bg-amber-50 border border-amber-200 text-amber-800 rounded-2xl text-xs font-bold">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                {pendingCount} {isReadOnly ? 'Permohonan Menunggu Approval' : 'Permohonan Butuh Persetujuan'}
              </span>
            </div>
          )}
        </div>
      )}

      {feedbackMessage && (
        <div
          className={`flex items-center gap-2 p-4 rounded-2xl border text-xs font-medium animate-fadeIn ${
            feedbackMessage.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          {feedbackMessage.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          )}
          <span>{feedbackMessage.text}</span>
        </div>
      )}

      {/* Ringkasan Status Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => setFilterStatus('MENUNGGU')}
          className={`p-5 rounded-3xl text-left transition-all cursor-pointer shadow-[0_6px_24px_-8px_rgba(90,129,250,0.08)] ${
            filterStatus === 'MENUNGGU'
              ? 'bg-[#2C3D8F] text-white shadow-[0_14px_30px_-10px_rgba(44,61,143,0.45)]'
              : 'bg-white hover:bg-slate-50'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-[11px] font-bold uppercase tracking-wider ${filterStatus === 'MENUNGGU' ? 'text-[#CDDEFF]' : 'text-slate-400'}`}>
              Menunggu Approval
            </span>
            <div className={`w-9 h-9 rounded-2xl flex items-center justify-center font-bold ${filterStatus === 'MENUNGGU' ? 'bg-[#F97316] text-white shadow-xs' : 'bg-amber-50 text-amber-600'}`}>
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <span className={`text-2xl font-extrabold ${filterStatus === 'MENUNGGU' ? 'text-white' : 'text-amber-600'}`}>{pendingCount}</span>
            <span className={`text-[11px] block mt-0.5 ${filterStatus === 'MENUNGGU' ? 'text-[#CDDEFF]/85' : 'text-slate-400'}`}>Permohonan belum ditindaklanjuti</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFilterStatus('DISETUJUI')}
          className={`p-5 rounded-3xl text-left transition-all cursor-pointer shadow-[0_6px_24px_-8px_rgba(90,129,250,0.08)] ${
            filterStatus === 'DISETUJUI'
              ? 'bg-[#2C3D8F] text-white shadow-[0_14px_30px_-10px_rgba(44,61,143,0.45)]'
              : 'bg-white hover:bg-slate-50'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-[11px] font-bold uppercase tracking-wider ${filterStatus === 'DISETUJUI' ? 'text-[#CDDEFF]' : 'text-slate-400'}`}>
              Telah Disetujui
            </span>
            <div className={`w-9 h-9 rounded-2xl flex items-center justify-center font-bold ${filterStatus === 'DISETUJUI' ? 'bg-white/15 text-emerald-300' : 'bg-emerald-50 text-emerald-600'}`}>
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <span className={`text-2xl font-extrabold ${filterStatus === 'DISETUJUI' ? 'text-white' : 'text-emerald-600'}`}>{approvedCount}</span>
            <span className={`text-[11px] block mt-0.5 ${filterStatus === 'DISETUJUI' ? 'text-[#CDDEFF]/85' : 'text-slate-400'}`}>Izin/Cuti resmi disahkan</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFilterStatus('DITOLAK')}
          className={`p-5 rounded-3xl text-left transition-all cursor-pointer shadow-[0_6px_24px_-8px_rgba(90,129,250,0.08)] ${
            filterStatus === 'DITOLAK'
              ? 'bg-[#2C3D8F] text-white shadow-[0_14px_30px_-10px_rgba(44,61,143,0.45)]'
              : 'bg-white hover:bg-slate-50'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-[11px] font-bold uppercase tracking-wider ${filterStatus === 'DITOLAK' ? 'text-[#CDDEFF]' : 'text-slate-400'}`}>
              Ditolak
            </span>
            <div className={`w-9 h-9 rounded-2xl flex items-center justify-center font-bold ${filterStatus === 'DITOLAK' ? 'bg-white/15 text-rose-300' : 'bg-rose-50 text-rose-600'}`}>
              <XCircle className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <span className={`text-2xl font-extrabold ${filterStatus === 'DITOLAK' ? 'text-white' : 'text-rose-600'}`}>{rejectedCount}</span>
            <span className={`text-[11px] block mt-0.5 ${filterStatus === 'DITOLAK' ? 'text-[#CDDEFF]/85' : 'text-slate-400'}`}>Permohonan tidak di-ACC</span>
          </div>
        </button>
      </div>

      {/* Filter Toolbar Mengambang */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari nama pegawai, NIP, atau alasan..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-2xl bg-white pl-11 pr-4 py-2.5 text-xs sm:text-sm text-slate-700 placeholder:text-slate-400 shadow-[0_4px_16px_-6px_rgba(90,129,250,0.1)] outline-none focus:ring-2 focus:ring-[#5A81FA]/25"
            />
          </div>

          <div className="flex items-center gap-1.5 rounded-2xl bg-white px-4 py-2.5 shadow-[0_4px_16px_-6px_rgba(90,129,250,0.1)]">
            <Building2 className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={filterUnit}
              onChange={(e) => setFilterUnit(e.target.value)}
              className="bg-transparent text-xs font-semibold text-slate-600 outline-none cursor-pointer"
            >
              <option value="ALL">Semua Unit Kerja</option>
              {unitOptions.map((unit) => (
                <option key={unit.kode} value={unit.kode}>
                  Unit {unit.kode}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-1.5 rounded-2xl bg-white p-1 shadow-[0_4px_16px_-6px_rgba(90,129,250,0.1)] w-fit">
          {([
            { key: 'ALL', label: 'Semua' },
            { key: 'MENUNGGU', label: 'Menunggu' },
            { key: 'DISETUJUI', label: 'Disetujui' },
            { key: 'DITOLAK', label: 'Ditolak' },
          ] as const).map((tab) => (
            <button
              type="button"
              key={tab.key}
              onClick={() => setFilterStatus(tab.key)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                filterStatus === tab.key ? 'bg-[#5A81FA] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Daftar Pengajuan Card List */}
      <div className="space-y-3">
        {filteredList.map((item) => (
          <div
            key={item.id}
            className="bg-white rounded-3xl p-5 sm:p-6 shadow-[0_6px_24px_-8px_rgba(90,129,250,0.08)] hover:shadow-md transition-all flex flex-col md:flex-row md:items-center justify-between gap-5"
          >
            <div className="space-y-3 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-base text-slate-800">{item.nama}</span>
                <span className="text-xs text-slate-400">NIP: {item.nip}</span>
                <span className="text-xs font-semibold bg-blue-50 text-blue-700 px-2.5 py-0.5 rounded-md border border-blue-200">
                  {item.unitKerja}
                </span>
                <span
                  className={`text-xs font-bold px-2.5 py-0.5 rounded-md ${
                    item.jenis === 'CUTI'
                      ? 'bg-purple-50 text-purple-700 border border-purple-200'
                      : item.jenis === 'SAKIT'
                      ? 'bg-rose-50 text-rose-700 border border-rose-200'
                      : 'bg-[#F2F5FF] text-[#5A81FA] border border-[#CDDEFF]'
                  }`}
                >
                  {item.jenis === 'CUTI'
                    ? 'Cuti Tahunan'
                    : item.jenis === 'SAKIT'
                    ? 'Izin Sakit'
                    : item.jenis === 'DINAS_LUAR'
                    ? 'Izin Dinas Luar'
                    : 'Izin Tidak Masuk'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
                <span className="flex items-center gap-1.5 text-slate-700 font-medium">
                  <Calendar className="w-3.5 h-3.5 text-blue-500" />
                  Periode: <strong className="text-slate-900">{formatTanggalDisplay(item.mulai)} s/d {formatTanggalDisplay(item.selesai)}</strong>
                </span>
                <span className="flex items-center gap-1.5 text-slate-400">
                  <Clock className="w-3.5 h-3.5" />
                  Diajukan: {item.tanggalPengajuan || 'Baru Saja'}
                </span>
              </div>

              <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 text-xs text-slate-700 space-y-1">
                <p className="font-semibold text-slate-500 text-[11px] uppercase tracking-wider">Keterangan / Alasan:</p>
                <p className="italic">"{item.alasan}"</p>
              </div>

              {(item.dokumenLampiran || item.dokumenLampiranUrl) && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#F2F5FF] border border-[#CDDEFF] px-3.5 py-2.5 text-xs">
                  <div className="flex items-center gap-2 min-w-0 text-[#2C3D8F] font-semibold">
                    <FileText className="w-4 h-4 text-[#5A81FA] shrink-0" />
                    <span className="truncate">
                      Lampiran: {item.dokumenLampiran || 'Surat Keterangan'}
                    </span>
                  </div>
                  {item.dokumenLampiranUrl ? (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPreviewItem(item)}
                        className="inline-flex items-center gap-1 rounded-xl bg-white px-3 py-1.5 text-[11px] font-bold text-[#2C3D8F] shadow-2xs hover:bg-[#5A81FA] hover:text-white transition cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Lihat Surat
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadFileUrl(
                            item.dokumenLampiranUrl,
                            item.dokumenLampiran || `lampiran-${item.id}`,
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-xl bg-white px-3 py-1.5 text-[11px] font-bold text-slate-700 shadow-2xs hover:bg-slate-100 transition cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 text-[#5A81FA]" />
                        Unduh
                      </button>
                    </div>
                  ) : (
                    <span className="text-[11px] text-slate-500">
                      Berkas belum tersedia untuk pratinjau
                    </span>
                  )}
                </div>
              )}

              {item.catatanPenolakan && item.status === 'DITOLAK' && (
                <div className="bg-rose-50 p-3 rounded-xl border border-rose-200 text-xs text-rose-800 space-y-1">
                  <p className="font-bold text-rose-600 text-[11px] uppercase tracking-wider">Alasan Penolakan Atasan:</p>
                  <p>"{item.catatanPenolakan}"</p>
                </div>
              )}

              {item.disetujuiOleh && (
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>
                    Diproses oleh: <strong>{item.disetujuiOleh}</strong> ({item.disetujuiPada || '-'})
                  </span>
                </div>
              )}
            </div>

            {/* Tombol Aksi Persetujuan / Status Pemantauan */}
            <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
              {item.status === 'MENUNGGU' ? (
                isReadOnly ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-extrabold bg-amber-50 text-amber-700 border border-amber-200">
                    <Clock className="w-3.5 h-3.5" /> Menunggu Approval
                  </span>
                ) : (
                  <>
                    <button
                      onClick={() => handleReject(item.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 hover:border-rose-400 transition cursor-pointer"
                    >
                      <X className="w-4 h-4" /> Tolak
                    </button>
                    <button
                      onClick={() => handleApprove(item.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 shadow-md shadow-emerald-600/20 transition cursor-pointer"
                    >
                      <Check className="w-4 h-4" /> Setujui (ACC)
                    </button>
                  </>
                )
              ) : (
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-extrabold ${
                    item.status === 'DISETUJUI'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-rose-50 text-rose-700 border border-rose-200'
                  }`}
                >
                  {item.status === 'DISETUJUI' ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" /> Disetujui
                    </>
                  ) : (
                    <>
                      <XCircle className="w-3.5 h-3.5" /> Ditolak
                    </>
                  )}
                </span>
              )}
            </div>
          </div>
        ))}

        {filteredList.length === 0 && (
          <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white p-12 text-center text-slate-400 space-y-2">
            <CalendarCheck className="mx-auto w-10 h-10 text-slate-300" />
            <p className="text-sm font-semibold text-slate-600">Tidak ada pengajuan izin / cuti pada filter ini</p>
            <p className="text-xs text-slate-400">
              {isReadOnly
                ? 'Pengajuan izin / cuti yang dikirimkan pegawai akan muncul di daftar pemantauan ini.'
                : 'Pengajuan baru yang dikirimkan pegawai akan langsung muncul di antrean ini untuk diverifikasi.'}
            </p>
          </div>
        )}
      </div>

      {/* Modal Pratinjau Surat Keterangan / Lampiran Izin & Cuti */}
      {previewItem?.dokumenLampiranUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="w-full max-w-3xl rounded-3xl bg-white shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-slate-100 bg-[#F5F7FB]">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 truncate">
                  Pratinjau Lampiran — {previewItem.nama}
                </h3>
                <p className="text-xs text-slate-500 truncate">
                  {previewItem.dokumenLampiran || 'Surat Keterangan'}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    downloadFileUrl(
                      previewItem.dokumenLampiranUrl,
                      previewItem.dokumenLampiran || `lampiran-${previewItem.id}`,
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#5A81FA] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#466BE0] transition cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Unduh
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  className="rounded-xl p-2 text-slate-500 hover:bg-white hover:text-slate-800 transition cursor-pointer"
                  aria-label="Tutup pratinjau"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-5 bg-slate-100 flex items-center justify-center">
              {previewItem.dokumenLampiranUrl.startsWith('data:image/') ||
              /\.(png|jpe?g|webp|gif)$/i.test(previewItem.dokumenLampiran || '') ? (
                <img
                  src={previewItem.dokumenLampiranUrl}
                  alt={previewItem.dokumenLampiran || 'Lampiran Surat'}
                  className="max-h-[70vh] w-auto rounded-xl shadow-md object-contain bg-white"
                />
              ) : previewItem.dokumenLampiranUrl.startsWith('data:application/pdf') ||
                /\.pdf$/i.test(previewItem.dokumenLampiran || '') ? (
                <iframe
                  title={previewItem.dokumenLampiran || 'Pratinjau PDF'}
                  src={previewItem.dokumenLampiranUrl}
                  className="w-full h-[70vh] rounded-xl border border-slate-200 bg-white"
                />
              ) : (
                <div className="text-center space-y-3 py-10">
                  <FileText className="w-12 h-12 text-[#5A81FA] mx-auto" />
                  <p className="text-sm font-semibold text-slate-700">
                    Pratinjau langsung tidak tersedia untuk format berkas ini.
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      downloadFileUrl(
                        previewItem.dokumenLampiranUrl,
                        previewItem.dokumenLampiran || `lampiran-${previewItem.id}`,
                      )
                    }
                    className="inline-flex items-center gap-2 rounded-2xl bg-[#5A81FA] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#466BE0] transition cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    Unduh untuk Melihat Berkas
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
