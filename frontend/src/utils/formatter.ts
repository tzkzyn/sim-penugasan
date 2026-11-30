// Mengonversi objek Date menjadi string YYYY-MM-DD lokal
export const toIsoDateString = (d: Date = new Date()): string => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// Mem-parsing string tanggal (utamanya YYYY-MM-DD) secara lokal agar bebas pergeseran UTC
export const parseLocalDate = (dateString?: string): Date | null => {
  if (!dateString) return null;
  const trimmed = dateString.trim();
  const isoDateOnly = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  const dateObj = isoDateOnly
    ? new Date(Number(isoDateOnly[1]), Number(isoDateOnly[2]) - 1, Number(isoDateOnly[3]))
    : new Date(trimmed);
  return Number.isNaN(dateObj.getTime()) ? null : dateObj;
};

// Format tanggal Indonesia lengkap (contoh: 27 Juli 2026)
export const formatDate = (dateString?: string, fallback = '-'): string => {
  if (!dateString) return fallback;
  try {
    const dateObj = parseLocalDate(dateString);
    if (!dateObj) return dateString;
    return dateObj.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return dateString;
  }
};

// Format tanggal singkat DD/MM/YYYY dari YYYY-MM-DD
export const formatShortDate = (tanggal: string): string => {
  const parts = tanggal.split('-');
  if (parts.length !== 3) return tanggal;
  const [tahun, bulan, hari] = parts;
  return `${hari}/${bulan}/${tahun}`;
};

// Format rentang tanggal singkat DD/MM/YYYY s/d DD/MM/YYYY
export const formatDateRange = (
  tanggalMulai: string,
  tanggalSelesai: string,
): string => {
  const mulai = formatShortDate(tanggalMulai);
  return !tanggalSelesai || tanggalMulai === tanggalSelesai
    ? mulai
    : `${mulai} s/d ${formatShortDate(tanggalSelesai)}`;
};

// Format tanggal & bulan singkat (contoh: 27 Jul)
export const formatDayMonthShort = (isoDate?: string): string => {
  if (!isoDate) return '-';
  try {
    const d = parseLocalDate(isoDate);
    if (!d) return isoDate.slice(0, 10);
    return d.toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
    });
  } catch {
    return isoDate.slice(0, 10);
  }
};

// Format bulan dan tahun (contoh: November 2026)
export const formatMonthYear = (isoDate: string): string => {
  try {
    const d = parseLocalDate(isoDate);
    if (!d) return isoDate;
    return d.toLocaleDateString('id-ID', {
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return isoDate;
  }
};

// Format hari lengkap beserta tanggal (contoh: Senin, 23 November 2026)
export const formatFullWeekdayDate = (dateObj: Date = new Date()): string =>
  dateObj.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

// Format jam dan menit singkat (contoh: 08.30)
export const formatTimeShort = (dateOrIso?: Date | string | null): string => {
  if (!dateOrIso) return '-';
  try {
    const d = typeof dateOrIso === 'string' ? new Date(dateOrIso) : dateOrIso;
    if (Number.isNaN(d.getTime())) return '-';
    return d.toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '-';
  }
};

// Format tanggal dan waktu singkat (contoh: 23 Nov 2026, 08.30)
export const formatDateTimeShort = (dateObj: Date = new Date()): string =>
  dateObj.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

// Format stempel waktu lokal YYYY-MM-DD HH:mm untuk riwayat workflow
export const formatLocalTimestamp = (dateObj: Date = new Date()): string => {
  const hh = String(dateObj.getHours()).padStart(2, '0');
  const mm = String(dateObj.getMinutes()).padStart(2, '0');
  return `${toIsoDateString(dateObj)} ${hh}:${mm}`;
};

// Parse string tanggal+jam (ISO atau YYYY-MM-DD HH:mm lokal) tanpa mengarang jam untuk tanggal tanpa waktu
export const parseTimestampWithTime = (raw?: string | null): Date | null => {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const localDateTimeMatch = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed);
  if (localDateTimeMatch) {
    const [, y, m, d, hh, mm, ss] = localDateTimeMatch;
    const parsed = new Date(
      Number(y),
      Number(m) - 1,
      Number(d),
      Number(hh),
      Number(mm),
      Number(ss || '0'),
    );
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return null;
  }

  if (/\d{2}:\d{2}/.test(trimmed)) {
    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  return null;
};

// Format tanggal & jam peluncuran surat (contoh: 26 Nov 2026 • 10:42 WIB)
export const formatLaunchDateTime = (dateObj?: Date | null): string => {
  if (!dateObj || Number.isNaN(dateObj.getTime())) return '';
  const datePart = dateObj.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const hh = String(dateObj.getHours()).padStart(2, '0');
  const mm = String(dateObj.getMinutes()).padStart(2, '0');
  return `${datePart} • ${hh}:${mm} WIB`;
};

// Format tampilan lokasi ringkas dengan akhiran Jawa Barat untuk wilayah administratif
export const formatLokasiDisplay = (lokasi?: string | null): string => {
  const cleaned = (lokasi ?? '').trim();
  if (!cleaned) return '';
  const lower = cleaned.toLowerCase();
  if (lower.includes('jawa barat') || cleaned.includes(',')) return cleaned;
  if (
    lower.includes('kota ') ||
    lower.includes('kabupaten ') ||
    lower.includes('kecamatan ')
  ) {
    return `${cleaned}, Jawa Barat`;
  }
  return cleaned;
};

// Format lokasi singkat (hanya tambahkan Jawa Barat jika belum ada provinsi lain)
export const formatLokasiKhusus = (lokasi: string): string => {
  const cleaned = lokasi.trim();
  if (!cleaned) return '';
  const hasOtherProvince = cleaned.includes(',') && !/jawa barat$/i.test(cleaned);
  let result = cleaned.replace(/,?\s*jawa barat$/i, '').trim();
  result = result.replace(/^kecamatan\s+/i, '').trim();
  result = result.replace(/^desa\s+/i, '').trim();
  result = result.replace(/^kelurahan\s+/i, '').trim();
  result = result.replace(/^kota\s+/i, 'Kota ').trim();
  result = result.replace(/^kabupaten\s+/i, 'Kabupaten ').trim();
  return hasOtherProvince ? result : `${result}, Jawa Barat`;
};

const HONORIFIC_PREFIXES = new Set(['dr.', 'drs.', 'dra.', 'prof.', 'ir.', 'h.', 'hj.']);

// Ambil nama panggilan depan tanpa gelar awalan (Hj., H., Dr., Ir., dll.)
export const getDisplayFirstName = (nama?: string, fallback = 'Pengguna'): string => {
  const parts = (nama || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return fallback;
  const firstReal = parts.find((part) => !HONORIFIC_PREFIXES.has(part.toLowerCase()));
  return (firstReal || parts[0]).replace(/,+$/, '');
};

// Ambil 1-2 huruf inisial nama pegawai (melewati gelar awalan)
export const getInitials = (nama?: string): string => {
  const parts = (nama || '')
    .trim()
    .split(/\s+/)
    .map((p) => p.replace(/,+$/, ''))
    .filter((p) => Boolean(p) && !HONORIFIC_PREFIXES.has(p.toLowerCase()));
  if (parts.length === 0) return 'PG';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

// Abaikan foto avatar bawaan/stok lama agar tampilan awal polos (inisial) sampai user mengunggah sendiri
export const sanitizeCustomAvatar = (rawAvatar?: string): string | undefined => {
  const trimmed = (rawAvatar || '').trim();
  if (!trimmed) return undefined;
  const lower = trimmed.toLowerCase();
  if (
    lower.includes('/pp-navbar-') ||
    lower.startsWith('https://images.unsplash.com/photo-') ||
    lower.startsWith('https://ui-avatars.com/')
  ) {
    return undefined;
  }
  return trimmed;
};

// Kelas badge warna berdasarkan role akun pegawai
export const getRoleBadgeClass = (role?: string): string => {
  if (role === 'SUPER_ADMIN') return 'bg-purple-50 text-purple-700 border-purple-200';
  if (role === 'ADMIN') return 'bg-indigo-50 text-indigo-700 border-indigo-200';
  if (role === 'APPROVAL') return 'bg-amber-50 text-amber-700 border-amber-200';
  return 'bg-emerald-50 text-emerald-700 border-emerald-200';
};

// Menentukan base path URL berdasarkan role user
export const getRoleBasePath = (
  role?: string,
): '/super-admin' | '/admin' | '/approval' | '/user' => {
  const normalized = role?.trim().toUpperCase();
  if (normalized === 'SUPER_ADMIN') return '/super-admin';
  if (normalized === 'ADMIN') return '/admin';
  if (normalized === 'APPROVAL') return '/approval';
  return '/user';
};

// Menentukan base path panel admin (/super-admin atau /admin)
export const getAdminBasePath = (role?: string): '/super-admin' | '/admin' =>
  role?.trim().toUpperCase() === 'SUPER_ADMIN' ? '/super-admin' : '/admin';

// Mengekstrak username otomatis dari alamat email
export const deriveUsernameFromEmail = (email?: string): string => {
  if (!email || !email.includes('@')) return '';
  return email
    .split('@')[0]
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '');
};
