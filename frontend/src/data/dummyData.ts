import type {
  Pegawai,
  AjuanSuratTugas,
  PresensiItem,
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
    password: 'password123',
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
    password: 'password123',
    role: 'ADMIN',
  },
  {
    id: 'peg-03',
    nama: 'Hj. Anita Purnamasari, S.Kom., M.T.',
    nip: '198106142006042011',
    unitKerja: 'Fastingkom',
    jabatan: 'Koordinator Bidang & Pembimbing Teknis',
    pangkatGolongan: 'Pembina / IV/a',
    telepon: '081322334455',
    email: 'anita.purnamasari@pemda.go.id',
    username: 'anita.purnamasari',
    password: 'password123',
    role: 'APPROVAL',
  },
  {
    id: 'peg-04',
    nama: 'Drs. H. Mulyadi, M.Si.',
    nip: '197805122002121003',
    unitKerja: 'RBI',
    jabatan: 'Kepala Subbagian Umum & Kepegawaian',
    pangkatGolongan: 'Penata Tingkat I / III/d',
    telepon: '081298765432',
    email: 'mulyadi@pemda.go.id',
    username: 'mulyadi',
    password: 'password123',
    role: 'APPROVAL',
  },
  {
    id: 'peg-05',
    nama: 'Rahmat Hidayat, S.STP.',
    nip: '199008202014031002',
    unitKerja: 'Kepeg',
    jabatan: 'Analis Kepegawaian Ahli Muda',
    pangkatGolongan: 'Penata / III/c',
    telepon: '081211223344',
    email: 'rahmat.hidayat@pemda.go.id',
    username: 'rahmat.hidayat',
    password: 'password123',
    role: 'ADMIN',
  },
  {
    id: 'peg-06',
    nama: 'Siti Nurhaliza, S.E.',
    nip: '199312052019032008',
    unitKerja: 'PM',
    jabatan: 'Pengelola Penugasan & Program',
    pangkatGolongan: 'Penata Muda Tingkat I / III/b',
    telepon: '081399887766',
    email: 'siti.nurhaliza@pemda.go.id',
    username: 'siti.nurhaliza',
    password: 'password123',
    role: 'USER',
  },
  {
    id: 'peg-07',
    nama: 'Budi Santoso, S.Kom.',
    nip: '199507102020121004',
    unitKerja: 'Fastingkom',
    jabatan: 'Pranata Komputer Ahli Pertama',
    pangkatGolongan: 'Penata Muda / III/a',
    telepon: '081244556677',
    email: 'budi.santoso@pemda.go.id',
    username: 'budi.santoso',
    password: 'password123',
    role: 'USER',
  },
  {
    id: 'peg-08',
    nama: 'Pegawai Pelaksana',
    nip: '199204152015032001',
    unitKerja: 'RBI',
    jabatan: 'Pelaksana Teknis Lapangan',
    pangkatGolongan: 'Pengatur / II/c',
    telepon: '081355667788',
    email: 'pegawai@pemda.go.id',
    username: 'pegawai',
    password: 'password123',
    role: 'USER',
  },
];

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
        if (valid.length > 0) return valid;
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
  dummyPegawaiList.splice(0, dummyPegawaiList.length, ...nextList);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(PEGAWAI_STORAGE_KEY, JSON.stringify(nextList));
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

// Data Sampel Presensi Pegawai Lain (Dikosongkan)
export const dummyPresensiPegawaiLain: PresensiItem[] = [];

// Helper Warna per Unit Kerja
export const UNIT_COLORS: Record<string, { bg: string; text: string; border: string; hex: string }> = {
  'RBI': { bg: 'bg-indigo-100', text: 'text-indigo-800', border: 'border-indigo-500', hex: '#6366f1' },
  'Fastingkom': { bg: 'bg-emerald-100', text: 'text-emerald-800', border: 'border-emerald-500', hex: '#10b981' },
  'Kepeg': { bg: 'bg-blue-100', text: 'text-blue-800', border: 'border-blue-500', hex: '#3b82f6' },
  'PM': { bg: 'bg-amber-100', text: 'text-amber-800', border: 'border-amber-500', hex: '#f59e0b' },
};
