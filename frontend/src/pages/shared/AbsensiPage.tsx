import { useEffect, useState, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { usePresensiStorage } from '@/hooks/usePresensiStorage';
import { formatFullWeekdayDate } from '@/utils/formatter';
import {
  CalendarCheck,
  User,
  Users,
  Clock,
  CheckCircle2,
  CheckSquare,
  Calendar as CalendarIcon,
  ArrowUpRight,
} from 'lucide-react';
import { UserPresensiPegawaiLainTab } from '@/components/user/UserPresensiPegawaiLainTab';
import { ApprovalCutiPage } from '@/pages/shared/ApprovalCutiPage';

export const AbsensiPage = () => {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const canVerifyCuti = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';
  const tabParam = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<'PRIBADI' | 'PEGAWAI_LAIN' | 'VERIFIKASI_CUTI'>(
    tabParam === 'verifikasi-cuti' && canVerifyCuti
      ? 'VERIFIKASI_CUTI'
      : tabParam === 'pegawai-lain'
        ? 'PEGAWAI_LAIN'
        : 'PRIBADI',
  );
  const [tanggalHariIni, setTanggalHariIni] = useState(() => new Date());
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const {
    riwayatPresensi,
    sudahAbsenMasuk,
    jamMasukSimulasi,
    sudahAbsenPulang,
    jamPulangSimulasi,
    recordClockIn,
    recordClockOut,
  } = usePresensiStorage(user);

  // Perbarui tanggal secara berkala
  useEffect(() => {
    const timer = window.setInterval(() => setTanggalHariIni(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  // Handle Absen Masuk Click
  const handleAbsenMasuk = () => {
    const result = recordClockIn();
    if (!result) return;
    setToastMessage(`Presensi Masuk berhasil dicatat pada pukul ${result.timeNow} (${result.status}).`);
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Handle Absen Pulang Click
  const handleAbsenPulang = () => {
    const timeNow = recordClockOut();
    if (!timeNow) return;
    setToastMessage(`Presensi Pulang berhasil dicatat pada pukul ${timeNow}. Selamat beristirahat!`);
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Riwayat Presensi Saya (Pribadi)
  const myAttendanceList = useMemo(() => {
    if (!user?.nip) return riwayatPresensi;
    return riwayatPresensi.filter((r) => r.nip === user.nip);
  }, [riwayatPresensi, user]);

  // Statistik Real-time Presensi Saya
  const totalHadirCount = myAttendanceList.filter((r) => r.status === 'HADIR').length;
  const totalTerlambatCount = myAttendanceList.filter((r) => r.status === 'TERLAMBAT').length;
  const totalIzinCount = myAttendanceList.filter((r) => r.status === 'IZIN' || r.status === 'SAKIT').length;
  const totalAlfaCount = myAttendanceList.filter((r) => r.status === 'ALFA').length;
  const totalHariRekap = totalHadirCount + totalTerlambatCount + totalIzinCount + totalAlfaCount;
  const persentaseKehadiranReal = totalHariRekap > 0
    ? Math.round(((totalHadirCount + totalTerlambatCount) / totalHariRekap) * 100)
    : 0;

  return (
    <div className="space-y-6 max-w-[1400px] mx-auto">
      {/* Header + Tab Pill */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#29226D] text-white flex items-center justify-center shadow-sm shadow-[#29226D]/25 shrink-0">
            <CalendarCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900 tracking-tight">Manajemen Presensi &amp; Kehadiran</h1>
            <p className="text-xs text-slate-400">
              Rekap presensi harian, clock-in/out kehadiran, dan log presensi pegawai.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 rounded-2xl bg-white p-1 shadow-[0_4px_16px_-6px_rgba(41,34,109,0.1)] text-xs font-semibold w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('PRIBADI')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all cursor-pointer ${
              activeTab === 'PRIBADI' ? 'bg-[#29226D] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>Presensi Saya</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('PEGAWAI_LAIN')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all cursor-pointer ${
              activeTab === 'PEGAWAI_LAIN' ? 'bg-[#29226D] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Presensi Pegawai Lain</span>
          </button>
          {canVerifyCuti && (
            <button
              type="button"
              onClick={() => setActiveTab('VERIFIKASI_CUTI')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all cursor-pointer ${
                activeTab === 'VERIFIKASI_CUTI' ? 'bg-[#29226D] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CheckSquare className="w-3.5 h-3.5" />
              <span>Verifikasi Izin &amp; Cuti</span>
            </button>
          )}
        </div>
      </div>

      {toastMessage && (
        <div className="flex items-center gap-2 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* SUB-MENU 1: PRESENSI PRIBADI */}
      {activeTab === 'PRIBADI' && (
        <div className="space-y-6">
          {/* Card Form Action Presensi Hari Ini + 4 Ringkasan */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
            <div className="xl:col-span-5 bg-[#29226D] text-white p-6 rounded-3xl shadow-[0_14px_30px_-10px_rgba(41,34,109,0.55)] space-y-5 flex flex-col justify-between">
              <div>
                <span className="inline-flex items-center rounded-full bg-white/15 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  Status Presensi Hari Ini
                </span>
                <h3 className="text-xl font-extrabold mt-3 tracking-tight">
                  {formatFullWeekdayDate(tanggalHariIni)}
                </h3>
              </div>

              <div className="bg-white/10 p-4 rounded-2xl space-y-2.5 border border-white/15">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-indigo-200">Jam Masuk:</span>
                  <span className="font-mono font-bold text-sm text-white">{jamMasukSimulasi || '-'}</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-indigo-200">Jam Pulang:</span>
                  <span className="font-mono font-bold text-sm text-white">{sudahAbsenPulang ? jamPulangSimulasi : '-'}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={sudahAbsenMasuk}
                  onClick={handleAbsenMasuk}
                  className={`py-2.5 px-3 rounded-2xl font-bold text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    sudahAbsenMasuk
                      ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/40 cursor-not-allowed'
                      : 'bg-emerald-500 hover:bg-emerald-400 text-white shadow-md'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{sudahAbsenMasuk ? 'Sudah Masuk' : 'Absen Masuk'}</span>
                </button>

                <button
                  type="button"
                  disabled={!sudahAbsenMasuk || sudahAbsenPulang}
                  onClick={handleAbsenPulang}
                  className={`py-2.5 px-3 rounded-2xl font-bold text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    sudahAbsenPulang
                      ? 'bg-amber-500/25 text-amber-200 border border-amber-400/40 cursor-not-allowed'
                      : sudahAbsenMasuk
                      ? 'bg-[#F59E0B] hover:bg-amber-400 text-white shadow-md'
                      : 'bg-white/15 text-white/50 cursor-not-allowed'
                  }`}
                >
                  <Clock className="w-4 h-4" />
                  <span>{sudahAbsenPulang ? 'Sudah Pulang' : 'Absen Pulang'}</span>
                </button>
              </div>
            </div>

            {/* Statistik Quick Summary 2x2 */}
            <div className="xl:col-span-7 grid grid-cols-2 gap-4">
              <div className="bg-white p-5 rounded-3xl shadow-[0_6px_24px_-8px_rgba(41,34,109,0.08)] flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-slate-400">Hadir Tepat Waktu</p>
                  <span className="text-2xl font-extrabold text-slate-900 mt-1.5 block">{totalHadirCount} Hari</span>
                </div>
                <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
              </div>

              <div className={`p-5 rounded-3xl shadow-[0_6px_24px_-8px_rgba(41,34,109,0.08)] flex items-center justify-between gap-4 ${
                totalTerlambatCount > 0 ? 'bg-rose-50/70 ring-1 ring-rose-200' : 'bg-white'
              }`}>
                <div>
                  <p className="text-xs font-semibold text-slate-400 flex items-center gap-1.5">
                    <span>Terlambat Presensi</span>
                    {totalTerlambatCount > 0 && (
                      <span className="text-[10px] font-bold text-rose-600 bg-rose-100 px-1.5 py-0.5 rounded-full">
                        Perhatian
                      </span>
                    )}
                  </p>
                  <span className={`text-2xl font-extrabold mt-1.5 block ${totalTerlambatCount > 0 ? 'text-rose-700' : 'text-slate-900'}`}>
                    {totalTerlambatCount} Hari
                  </span>
                </div>
                <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                  totalTerlambatCount > 0 ? 'bg-rose-100 text-rose-600' : 'bg-amber-50 text-amber-600'
                }`}>
                  <Clock className="w-5 h-5" />
                </div>
              </div>

              <div className="bg-white p-5 rounded-3xl shadow-[0_6px_24px_-8px_rgba(41,34,109,0.08)] flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-slate-400">Izin / Sakit Resmi</p>
                  <span className="text-2xl font-extrabold text-slate-900 mt-1.5 block">{totalIzinCount} Hari</span>
                </div>
                <div className="w-11 h-11 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
                  <CalendarIcon className="w-5 h-5" />
                </div>
              </div>

              <div className="bg-white p-5 rounded-3xl shadow-[0_6px_24px_-8px_rgba(41,34,109,0.08)] flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-slate-400">Tingkat Kehadiran</p>
                  <span className="text-2xl font-extrabold text-[#29226D] mt-1.5 block">{persentaseKehadiranReal}%</span>
                </div>
                <div className="w-11 h-11 rounded-2xl bg-[#29226D]/10 text-[#29226D] flex items-center justify-center shrink-0">
                  <ArrowUpRight className="w-5 h-5" />
                </div>
              </div>
            </div>
          </div>

          {/* DETAIL RIWAYAT PRESENSI PRIBADI */}
          <div className="bg-white rounded-3xl p-6 shadow-[0_6px_24px_-8px_rgba(41,34,109,0.08)] space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#29226D]" />
                <span>Riwayat Presensi Pribadi</span>
              </h3>
              <span className="rounded-full bg-[#F5F7FB] px-3 py-1 text-xs font-semibold text-[#29226D]">
                {myAttendanceList.length} Catatan
              </span>
            </div>

            {myAttendanceList.length > 0 ? (
              <div className="space-y-2.5">
                <div className="hidden sm:grid grid-cols-12 gap-4 px-4 text-[11px] font-semibold text-slate-400">
                  <span className="col-span-3">Tanggal</span>
                  <span className="col-span-2">Jam Masuk</span>
                  <span className="col-span-2">Jam Keluar</span>
                  <span className="col-span-5">Status &amp; Keterangan</span>
                </div>

                {myAttendanceList.map((log) => (
                  <div
                    key={log.id}
                    className="grid grid-cols-1 sm:grid-cols-12 items-start sm:items-center gap-3 rounded-2xl bg-[#F8FAFD] px-4 py-3.5 text-xs sm:text-sm"
                  >
                    <div className="sm:col-span-3 font-mono font-bold text-slate-800">{log.tanggal}</div>
                    <div className="sm:col-span-2 font-mono font-semibold text-emerald-700">{log.jamMasuk}</div>
                    <div className="sm:col-span-2 font-mono font-semibold text-amber-700">{log.jamKeluar || '-'}</div>
                    <div className="sm:col-span-5 flex flex-wrap items-center gap-2 min-w-0">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                          log.status === 'HADIR'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : log.status === 'TERLAMBAT'
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : log.status === 'ALFA'
                            ? 'bg-red-100 text-red-800 border-red-300'
                            : 'bg-sky-50 text-sky-700 border-sky-200'
                        }`}
                      >
                        {log.status}
                      </span>
                      {log.keterangan && (
                        <span className="text-xs text-slate-500 truncate">{log.keterangan}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl bg-[#F8FAFD] px-4 py-10 text-center text-xs text-slate-400">
                Belum ada data riwayat presensi yang tercatat. Silakan lakukan Absen Masuk di atas.
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-MENU 2: PRESENSI PEGAWAI LAIN */}
      {activeTab === 'PEGAWAI_LAIN' && (
        <UserPresensiPegawaiLainTab riwayatPresensi={riwayatPresensi} />
      )}

      {/* SUB-MENU 3: VERIFIKASI IZIN & CUTI */}
      {activeTab === 'VERIFIKASI_CUTI' && canVerifyCuti && (
        <ApprovalCutiPage embedded />
      )}
    </div>
  );
};
