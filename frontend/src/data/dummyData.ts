import type {
  Pegawai,
  AjuanSuratTugas,
  RekapPresensiPribadi,
} from '@/types';

const PEGAWAI_STORAGE_KEY = 'sim_penugasan_pegawai_list';

const DEFAULT_PEGAWAI_LIST: Pegawai[] = [
  {
    id: 'peg-01',
    nama: 'Taryadi',
    nip: '2350081041',
    unitKerja: 'RBI',
    jabatan: 'Super Admin',
    pangkatGolongan: 'Penata Muda / III/a',
    telepon: '081234567890',
    email: 'taryadi@pemda.go.id',
    username: 'taryadi',
    role: 'SUPER_ADMIN',
  },
  {
    id: 'peg-02',
    nama: 'Admin Operasional',
    nip: '198503122010011002',
    unitKerja: 'RBI',
    jabatan: 'Administrator Sistem',
    pangkatGolongan: 'Penata / III/c',
    telepon: '081234567891',
    email: 'admin@pemda.go.id',
    username: 'admin',
    role: 'ADMIN',
  },
];

const stripPegawaiPassword = (pegawai: Pegawai): Pegawai => {
  const { password: _password, ...rest } = pegawai;
  void _password;
  return rest;
};

const loadInitialPegawaiList = (): Pegawai[] => {
  if (typeof window === 'undefined') return [...DEFAULT_PEGAWAI_LIST];
  try {
    const saved = window.localStorage.getItem(PEGAWAI_STORAGE_KEY);
    if (saved) {
      const parsed: unknown = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const valid = parsed.filter(
          (item): item is Pegawai =>
            !!item &&
            typeof item === 'object' &&
            typeof (item as Pegawai).id === 'string' &&
            typeof (item as Pegawai).nama === 'string' &&
            typeof (item as Pegawai).nip === 'string',
        );
        if (valid.length > 0) {
          const sanitized = valid.map(stripPegawaiPassword);
          if (valid.some((item) => item.password !== undefined)) {
            window.localStorage.setItem(
              PEGAWAI_STORAGE_KEY,
              JSON.stringify(sanitized),
            );
          }
          return sanitized;
        }
      }
    }
  } catch {
    // fallback ke data awal
  }
  return [...DEFAULT_PEGAWAI_LIST];
};

// Data Akun Pegawai (Mencakup seluruh unit: RBI, Fastingkom, Kepegawaian, PM)
export const dummyPegawaiList: Pegawai[] = loadInitialPegawaiList();

export const syncDummyPegawaiList = (nextList: Pegawai[]): void => {
  const sanitized = nextList.map(stripPegawaiPassword);
  dummyPegawaiList.splice(0, dummyPegawaiList.length, ...sanitized);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(PEGAWAI_STORAGE_KEY, JSON.stringify(sanitized));
    } catch {
      // abaikan storage penuh/terkunci
    }
  }
};

// Data Sampel Ajuan Surat Tugas (Dikosongkan - Siap diinput dari form)
export const dummyAjuanSuratTugas: AjuanSuratTugas[] = [];

// Data Sampel Rekap Presensi Pribadi (Dikosongkan / Nilai Nol Awal)
export const dummyPresensiPribadi: RekapPresensiPribadi = {
  totalHariKerja: 0,
  totalHadir: 0,
  totalIzin: 0,
  totalSakit: 0,
  totalAlfa: 0,
  totalTerlambat: 0,
  totalJamKerja: 0,
  persentaseKehadiran: 0,
  tukin: {
    periodeBulan: 'Bulan Berjalan',
    tunjanganDasar: 0,
    totalPotonganPersen: 0,
    totalPotonganNominal: 0,
    tunjanganDiterima: 0,
    rincianPotongan: [],
  },
};

// Helper Warna per Unit Kerja
export const UNIT_COLORS: Record<string, { bg: string; text: string; border: string; hex: string }> = {
  'RBI': { bg: 'bg-indigo-100', text: 'text-indigo-800', border: 'border-indigo-500', hex: '#6366f1' },
  'Fastingkom': { bg: 'bg-emerald-100', text: 'text-emerald-800', border: 'border-emerald-500', hex: '#10b981' },
  'Kepeg': { bg: 'bg-blue-100', text: 'text-blue-800', border: 'border-blue-500', hex: '#3b82f6' },
  'PM': { bg: 'bg-amber-100', text: 'text-amber-800', border: 'border-amber-500', hex: '#F97316' },
};
