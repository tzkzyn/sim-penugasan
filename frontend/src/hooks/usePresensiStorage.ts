import { useCallback, useEffect, useMemo, useState } from 'react';
import type { PengajuanCuti, PresensiItem, UnitKerjaType } from '@/types';
import { formatTimeShort, toIsoDateString } from '@/utils/formatter';

const PRESENSI_HISTORY_KEY = 'sim_riwayat_presensi';

const readPresensiHistory = (): PresensiItem[] => {
  try {
    const saved = localStorage.getItem(PRESENSI_HISTORY_KEY);
    if (saved) {
      const parsed: unknown = JSON.parse(saved);
      if (Array.isArray(parsed)) return parsed as PresensiItem[];
    }
  } catch {
    // ignore storage parse failure
  }
  return [];
};

const writePresensiHistory = (list: PresensiItem[]) => {
  try {
    localStorage.setItem(PRESENSI_HISTORY_KEY, JSON.stringify(list));
    window.dispatchEvent(new Event('storage'));
  } catch {
    // ignore storage write failure
  }
};

export const appendApprovedCutiToPresensi = (
  item: PengajuanCuti,
  approverName = 'Pimpinan',
) => {
  const attendanceList = readPresensiHistory();
  const newAttendanceRecord: PresensiItem = {
    id: `absen-cuti-${item.id}-${Date.now()}`,
    pegawaiId: String(item.nip || item.id),
    nama: item.nama,
    nip: item.nip,
    unitKerja: (item.unitKerja || 'RBI') as UnitKerjaType,
    tanggal: item.mulai,
    jamMasuk: '-',
    lokasiPresensiMasuk:
      item.jenis === 'DINAS_LUAR' ? 'Lokasi Penugasan Luar' : 'Izin / Cuti Resmi',
    status: item.jenis === 'SAKIT' ? 'SAKIT' : 'IZIN',
    keterangan: `${item.jenis}: ${item.alasan} (Disetujui oleh ${approverName})`,
  };
  writePresensiHistory([newAttendanceRecord, ...attendanceList]);
};

export const usePresensiStorage = (user?: {
  nip?: string;
  nama?: string;
  unitKerja?: UnitKerjaType;
} | null) => {
  const [riwayatPresensi, setRiwayatPresensi] = useState<PresensiItem[]>(readPresensiHistory);
  const [sudahAbsenMasuk, setSudahAbsenMasuk] = useState(false);
  const [jamMasukSimulasi, setJamMasukSimulasi] = useState<string | null>(null);
  const [sudahAbsenPulang, setSudahAbsenPulang] = useState(false);
  const [jamPulangSimulasi, setJamPulangSimulasi] = useState<string | null>(null);

  const todayDateStr = useMemo(() => toIsoDateString(), []);
  const todayStorageKey = `sim_presensi_today_${user?.nip || 'default'}_${todayDateStr}`;

  const loadAttendanceState = useCallback(() => {
    setRiwayatPresensi(readPresensiHistory());
    try {
      const todaySaved = localStorage.getItem(todayStorageKey);
      if (todaySaved) {
        const parsed = JSON.parse(todaySaved) as {
          sudahMasuk?: boolean;
          jamMasuk?: string | null;
          sudahPulang?: boolean;
          jamPulang?: string | null;
        };
        setSudahAbsenMasuk(Boolean(parsed.sudahMasuk));
        setJamMasukSimulasi(parsed.sudahMasuk ? (parsed.jamMasuk ?? null) : null);
        setSudahAbsenPulang(Boolean(parsed.sudahPulang));
        setJamPulangSimulasi(parsed.sudahPulang ? (parsed.jamPulang ?? null) : null);
      } else {
        setSudahAbsenMasuk(false);
        setJamMasukSimulasi(null);
        setSudahAbsenPulang(false);
        setJamPulangSimulasi(null);
      }
    } catch {
      // ignore
    }
  }, [todayStorageKey]);

  useEffect(() => {
    const initTimer = window.setTimeout(loadAttendanceState, 0);
    const handleStorageChange = () => loadAttendanceState();
    window.addEventListener('storage', handleStorageChange);
    const interval = window.setInterval(loadAttendanceState, 3000);
    return () => {
      window.clearTimeout(initTimer);
      window.removeEventListener('storage', handleStorageChange);
      window.clearInterval(interval);
    };
  }, [loadAttendanceState]);

  const recordClockIn = (): { timeNow: string; status: 'HADIR' | 'TERLAMBAT' } | null => {
    if (sudahAbsenMasuk) return null;
    const now = new Date();
    const timeNow = formatTimeShort(now);
    const isLate = now.getHours() > 8 || (now.getHours() === 8 && now.getMinutes() > 0);
    const status: 'HADIR' | 'TERLAMBAT' = isLate ? 'TERLAMBAT' : 'HADIR';

    const newRecord: PresensiItem = {
      id: `absen-${user?.nip || 'user'}-${Date.now()}`,
      pegawaiId: user?.nip || '199204152015032001',
      nama: user?.nama || 'Pegawai Pelaksana',
      nip: user?.nip || '199204152015032001',
      unitKerja: (user?.unitKerja || 'RBI') as UnitKerjaType,
      tanggal: todayDateStr,
      jamMasuk: timeNow,
      lokasiPresensiMasuk: 'Kantor Instansi (On-Site)',
      status,
      keterangan: isLate ? 'Presensi terlambat' : 'Tepat waktu',
    };

    const nextList = [
      newRecord,
      ...riwayatPresensi.filter((r) => !(r.tanggal === todayDateStr && r.nip === user?.nip)),
    ];
    setRiwayatPresensi(nextList);
    setSudahAbsenMasuk(true);
    setJamMasukSimulasi(timeNow);

    writePresensiHistory(nextList);
    try {
      localStorage.setItem(
        todayStorageKey,
        JSON.stringify({
          sudahMasuk: true,
          jamMasuk: timeNow,
          sudahPulang: false,
          jamPulang: null,
        }),
      );
    } catch {
      // ignore
    }

    return { timeNow, status };
  };

  const recordClockOut = (): string | null => {
    if (!sudahAbsenMasuk || sudahAbsenPulang) return null;
    const timeNow = formatTimeShort(new Date());
    const targetNip = user?.nip || '199204152015032001';

    const nextList = riwayatPresensi.map((item) => {
      if (item.tanggal === todayDateStr && item.nip === targetNip) {
        return {
          ...item,
          jamKeluar: timeNow,
          lokasiPresensiKeluar: 'Kantor Instansi (On-Site)',
        };
      }
      return item;
    });

    setRiwayatPresensi(nextList);
    setSudahAbsenPulang(true);
    setJamPulangSimulasi(timeNow);

    writePresensiHistory(nextList);
    try {
      const todaySaved = localStorage.getItem(todayStorageKey);
      const parsed = todaySaved ? (JSON.parse(todaySaved) as Record<string, unknown>) : {};
      localStorage.setItem(
        todayStorageKey,
        JSON.stringify({
          ...parsed,
          sudahPulang: true,
          jamPulang: timeNow,
        }),
      );
    } catch {
      // ignore
    }

    return timeNow;
  };

  return {
    riwayatPresensi,
    sudahAbsenMasuk,
    jamMasukSimulasi,
    sudahAbsenPulang,
    jamPulangSimulasi,
    recordClockIn,
    recordClockOut,
  };
};

