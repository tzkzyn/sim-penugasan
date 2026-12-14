export type UnitKerjaBackend = string;
export type RoleBackend = 'SUPER_ADMIN' | 'ADMIN' | 'PEGAWAI';

export interface PegawaiEntity {
  id: string;
  nama: string;
  nip: string;
  unitKerja: UnitKerjaBackend;
  jabatan: string;
  pangkatGolongan?: string;
  telepon?: string;
  email?: string;
  fotoAvatar?: string;
  username?: string;
  password?: string;
  role: RoleBackend;
}

export interface SuratTugasEntity {
  id: string;
  nomorSurat: string;
  perihal: string;
  unitKerja: string;
  tanggalMulai: string;
  tanggalSelesai: string;
  lokasiPenugasan: string;
  status: string;
  createdAt?: string;
  updatedAt?: string;
  [key: string]: unknown;
}

export interface PokjaEntity {
  id: string;
  kode: string;
  nama: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface NotifikasiEntity {
  id: string;
  targetRole: string;
  targetUserId?: string;
  targetNip?: string;
  title: string;
  desc: string;
  time: string;
  unread: boolean;
  category: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface PegawaiDbRow {
  id: string;
  nama: string;
  nip: string;
  unit_kerja: string;
  jabatan: string;
  pangkat_golongan: string | null;
  telepon: string | null;
  email: string | null;
  foto_avatar: string | null;
  username: string | null;
  password: string | null;
  role: string;
}

export const DEFAULT_POKJA_SEED: PokjaEntity[] = [
  { id: 'pokja-01', kode: 'RBI', nama: 'Reformasi Birokrasi' },
  { id: 'pokja-02', kode: 'Fastingkom', nama: 'Fasilitas & Mutu' },
  { id: 'pokja-03', kode: 'Kepeg', nama: 'Kepegawaian' },
  { id: 'pokja-04', kode: 'PM', nama: 'Penjaminan Mutu' },
];

const VALID_ROLES = new Set<RoleBackend>([
  'SUPER_ADMIN',
  'ADMIN',
  'PEGAWAI',
]);

export const asText = (value: unknown, fallback = ''): string =>
  typeof value === 'string' ? value : fallback;

export const capSqlText = (
  value: unknown,
  maxLen: number,
  fallback = '',
): string => asText(value, fallback).slice(0, maxLen);

export const normalizeUnitKerja = (value: unknown): UnitKerjaBackend => {
  if (typeof value === 'string' && value.trim()) {
    return value.trim().slice(0, 20);
  }
  return 'RBI';
};

export const normalizeRole = (value: unknown): RoleBackend => {
  if (typeof value === 'string') {
    const upper = value.trim().toUpperCase();
    if (VALID_ROLES.has(upper as RoleBackend)) {
      return upper as RoleBackend;
    }
  }
  return 'PEGAWAI';
};

const SAFE_AVATAR_URL_RE =
  /^(?:https?:\/\/|\/(?!\/)|data:image\/(?:png|jpeg|jpg|webp|gif);base64,)/i;

const SAFE_TASK_FILE_URL_RE =
  /^(?:https?:\/\/|blob:|\/(?!\/)|data:(?:image\/(?:png|jpeg|jpg|webp|gif)|application\/(?:pdf|msword|vnd\.openxmlformats-officedocument\.[a-z0-9.-]+|octet-stream));base64,)/i;

export const isSafeAvatarUrl = (url: string): boolean => {
  const trimmed = url.trim();
  return !trimmed || SAFE_AVATAR_URL_RE.test(trimmed);
};

export const isSafeTaskFileUrl = (url: string): boolean => {
  const trimmed = url.trim();
  return !trimmed || SAFE_TASK_FILE_URL_RE.test(trimmed);
};

export interface PegawaiScheduleRef {
  id?: string;
  nip?: string;
  nama?: string;
  username?: string;
}

export const isSamePegawaiRef = (
  a: PegawaiScheduleRef,
  b: PegawaiScheduleRef,
): boolean => {
  const namaA = (a.nama || '').trim().toLowerCase();
  const namaB = (b.nama || '').trim().toLowerCase();
  const userA = (a.username || '').trim().toLowerCase();
  const userB = (b.username || '').trim().toLowerCase();

  if (
    (a.id === 'peg-01' && namaA !== 'taryadi') ||
    (b.id === 'peg-01' && namaB !== 'taryadi')
  ) {
    return Boolean(
      (userA && userB && userA === userB) ||
      (namaA && namaB && namaA === namaB),
    );
  }

  if (a.id && b.id && a.id === b.id) return true;
  const nipA = (a.nip || '').trim();
  const nipB = (b.nip || '').trim();
  if (nipA && nipB && nipA !== '-' && nipB !== '-' && nipA === nipB) {
    return true;
  }
  if (userA && userB && userA === userB) return true;
  if (namaA && namaB && namaA === namaB) return true;
  return false;
};

export const deriveUsername = (
  email?: string,
  nama?: string,
  nip?: string,
): string => {
  if (email?.includes('@')) {
    const prefix = email
      .split('@')[0]
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, '');
    if (prefix) return prefix;
  }
  if (nama?.trim()) {
    const slug = nama
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '.')
      .replace(/^\.+|\.+$/g, '');
    if (slug) return slug;
  }
  return (nip || `user.${Date.now()}`).trim().toLowerCase();
};

export const sanitizePegawai = (entity: PegawaiEntity): PegawaiEntity => {
  const { password: _password, ...safe } = entity;
  void _password;
  return safe;
};

const PRIVILEGED_PEGAWAI_READ_ROLES = new Set([
  'SUPER_ADMIN',
  'ADMIN',
]);

export const isPrivilegedPegawaiReader = (role?: string): boolean =>
  PRIVILEGED_PEGAWAI_READ_ROLES.has((role || 'ADMIN').trim().toUpperCase());

type DirectoryPegawaiSource = {
  id?: unknown;
  nama?: unknown;
  nip?: unknown;
  unitKerja?: unknown;
  jabatan?: unknown;
  pangkatGolongan?: unknown;
  fotoAvatar?: unknown;
  role?: unknown;
};

export const toDirectoryPegawai = <T extends DirectoryPegawaiSource>(
  pegawai: T,
  options?: { includeOfficialSptFields?: boolean },
): T => {
  const directory: Record<string, unknown> = {
    id: pegawai.id,
    nama: pegawai.nama,
    nip:
      options?.includeOfficialSptFields &&
      typeof pegawai.nip === 'string' &&
      pegawai.nip.trim()
        ? pegawai.nip
        : '-',
    unitKerja: pegawai.unitKerja,
    jabatan: pegawai.jabatan,
    role: pegawai.role,
  };
  if (
    options?.includeOfficialSptFields &&
    typeof pegawai.pangkatGolongan === 'string' &&
    pegawai.pangkatGolongan.trim()
  ) {
    directory.pangkatGolongan = pegawai.pangkatGolongan;
  }
  if (pegawai.fotoAvatar !== undefined) {
    directory.fotoAvatar = pegawai.fotoAvatar;
  }
  return directory as T;
};

const hasMatchingViewerId = (entry: unknown, viewerId?: string): boolean => {
  if (!viewerId || !entry || typeof entry !== 'object') return false;
  const record = entry as { id?: unknown };
  return typeof record.id === 'string' && record.id === viewerId;
};

const stripSensitiveFromTaskPegawai = (
  entry: unknown,
  maskNonOwner: boolean,
  viewerId?: string,
  includeOfficialSptFields = false,
): unknown => {
  if (!entry || typeof entry !== 'object') return entry;
  const { password: _password, ...withoutPassword } = entry as Record<
    string,
    unknown
  >;
  void _password;
  if (!maskNonOwner || hasMatchingViewerId(withoutPassword, viewerId)) {
    return withoutPassword;
  }
  return toDirectoryPegawai(withoutPassword, { includeOfficialSptFields });
};

export const sanitizeTaskPegawaiData = <T extends Record<string, unknown>>(
  task: T,
  callerRole?: string,
  viewerId?: string,
): T => {
  const maskNonOwner = Boolean(
    callerRole && !isPrivilegedPegawaiReader(callerRole),
  );
  const assignedList = Array.isArray(task.pegawaiDitugaskan)
    ? task.pegawaiDitugaskan
    : [];
  const isViewerTeamMember =
    Boolean(viewerId) &&
    (hasMatchingViewerId(task.pengaju, viewerId) ||
      assignedList.some((item) => hasMatchingViewerId(item, viewerId)));

  const next: Record<string, unknown> = { ...task };

  if (next.pengaju !== undefined) {
    next.pengaju = stripSensitiveFromTaskPegawai(
      next.pengaju,
      maskNonOwner,
      viewerId,
      false,
    );
  }
  if (Array.isArray(next.pegawaiDitugaskan)) {
    next.pegawaiDitugaskan = next.pegawaiDitugaskan.map((item) =>
      stripSensitiveFromTaskPegawai(
        item,
        maskNonOwner,
        viewerId,
        isViewerTeamMember,
      ),
    );
  }
  return next as T;
};

export const mapRowToPegawai = (row: PegawaiDbRow): PegawaiEntity => ({
  id: row.id,
  nama: row.nama,
  nip: row.nip,
  unitKerja: normalizeUnitKerja(row.unit_kerja),
  jabatan: row.jabatan,
  pangkatGolongan: row.pangkat_golongan ?? undefined,
  telepon: row.telepon ?? undefined,
  email: row.email ?? undefined,
  fotoAvatar: row.foto_avatar ?? undefined,
  username: row.username ?? undefined,
  role: normalizeRole(row.role),
});

export const parseJsonPayload = <T>(payload: unknown): T => {
  if (typeof payload === 'string') {
    return JSON.parse(payload) as T;
  }
  return payload as T;
};
