import { apiService } from '@/api/apiService';
import type { AjuanSuratTugas, KategoriTemplateSurat, Pegawai } from '@/types';
import {
  formatDate,
  formatLaunchDateTime,
  parseLocalDate,
  parseTimestampWithTime,
  toIsoDateString,
} from '@/utils/formatter';

export const DEFAULT_JAM_MULAI = '08:00';
export const DEFAULT_JAM_SELESAI = '17:00';
export const MAX_UPLOAD_FILE_BYTES = 3 * 1024 * 1024; // 3 MB
const ALLOWED_DOC_EXTENSIONS = ['.pdf', '.doc', '.docx'] as const;
const ALLOWED_DOC_MIME_TYPES: Record<(typeof ALLOWED_DOC_EXTENSIONS)[number], string[]> = {
  '.pdf': ['application/pdf'],
  '.doc': ['application/msword'],
  '.docx': [
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/zip',
  ],
};
const GENERIC_DOC_MIME_TYPES = new Set(['', 'application/octet-stream']);

export interface ScheduleConflict {
  pegawai: Pegawai;
  conflictingTask: AjuanSuratTugas;
  overlapStartDate: string;
  overlapEndDate: string;
  targetTimeRange: string;
  conflictTimeRange: string;
}

export interface PegawaiDinasStats {
  totalDinas: number;
  dinasMingguIni: number;
  dinasBulanIni: number;
}

export const isSamePegawai = (a?: Pegawai | null, b?: Pegawai | null): boolean => {
  if (!a || !b) return false;
  const namaA = (a.nama || '').trim().toLowerCase();
  const namaB = (b.nama || '').trim().toLowerCase();
  const userA = (a.username || '').trim().toLowerCase();
  const userB = (b.username || '').trim().toLowerCase();

  // Cegah false match data lama peg-01 yang bukan Taryadi
  if ((a.id === 'peg-01' && namaA !== 'taryadi') || (b.id === 'peg-01' && namaB !== 'taryadi')) {
    return Boolean((userA && userB && userA === userB) || (namaA && namaB && namaA === namaB));
  }

  if (a.id && b.id && a.id === b.id) return true;
  const nipA = (a.nip || '').trim();
  const nipB = (b.nip || '').trim();
  if (nipA && nipB && nipA !== '-' && nipB !== '-' && nipA === nipB) return true;
  if (userA && userB && userA === userB) return true;
  if (namaA && namaB && namaA === namaB) return true;
  return false;
};

const parseReferenceDate = (refDateStr?: string): Date => {
  if (refDateStr && /^\d{4}-\d{2}-\d{2}/.test(refDateStr)) {
    const [y, m, d] = refDateStr.slice(0, 10).split('-').map(Number);
    const parsed = new Date(y, m - 1, d);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
};

const getWeekRangeIso = (refDate: Date): { start: string; end: string; label: string } => {
  const dayOfWeek = refDate.getDay(); // 0 = Minggu, 1 = Senin
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate() + diffToMonday);
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
  const fmt = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' });
  return {
    start: toIsoDateString(monday),
    end: toIsoDateString(sunday),
    label: `${fmt.format(monday)} – ${fmt.format(sunday)} ${sunday.getFullYear()}`,
  };
};

const getMonthRangeIso = (refDate: Date): { start: string; end: string; label: string } => {
  const first = new Date(refDate.getFullYear(), refDate.getMonth(), 1);
  const last = new Date(refDate.getFullYear(), refDate.getMonth() + 1, 0);
  const fmt = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' });
  return {
    start: toIsoDateString(first),
    end: toIsoDateString(last),
    label: fmt.format(first),
  };
};

const timeToMinutes = (timeStr: string): number => {
  const match = /^(\d{1,2}):(\d{2})/.exec(timeStr.trim());
  if (!match) return 8 * 60;
  return Number(match[1]) * 60 + Number(match[2]);
};

const doesTaskOverlapDateRange = (
  task: AjuanSuratTugas,
  rangeStart: string,
  rangeEnd: string,
): boolean => {
  if (!task.tanggalMulai) return false;
  const start = task.tanggalMulai.slice(0, 10);
  const end = (task.tanggalSelesai || task.tanggalMulai).slice(0, 10);
  return start <= rangeEnd && rangeStart <= end;
};

export const formatJamRange = (jamMulai?: string, jamSelesai?: string): string =>
  `${jamMulai || DEFAULT_JAM_MULAI} – ${jamSelesai || DEFAULT_JAM_SELESAI} WIB`;

export const resolveKategoriTemplate = (
  pegawaiCount: number,
  explicit?: KategoriTemplateSurat,
): KategoriTemplateSurat => {
  if (explicit === 'INDIVIDU' || explicit === 'BERDUA' || explicit === 'KELOMPOK') {
    return explicit;
  }
  if (pegawaiCount <= 1) return 'INDIVIDU';
  if (pegawaiCount === 2) return 'BERDUA';
  return 'KELOMPOK';
};

export const getKategoriLabel = (kategori: KategoriTemplateSurat): string => {
  switch (kategori) {
    case 'INDIVIDU':
      return 'Individu (1 Orang)';
    case 'BERDUA':
      return 'Berdua (2 Orang)';
    case 'KELOMPOK':
      return 'Kelompok (Tim)';
  }
};

export const detectScheduleConflicts = (
  candidate: {
    id?: string;
    tanggalMulai: string;
    tanggalSelesai: string;
    jamMulai?: string;
    jamSelesai?: string;
    pegawaiDitugaskan: Pegawai[];
  },
  allTasks: AjuanSuratTugas[],
): ScheduleConflict[] => {
  if (!candidate.tanggalMulai || candidate.pegawaiDitugaskan.length === 0) return [];

  const candStartDate = candidate.tanggalMulai.slice(0, 10);
  const candEndDate = (candidate.tanggalSelesai || candidate.tanggalMulai).slice(0, 10);
  const candJamMulai = candidate.jamMulai || DEFAULT_JAM_MULAI;
  const candJamSelesai = candidate.jamSelesai || DEFAULT_JAM_SELESAI;
  const candStartMin = timeToMinutes(candJamMulai);
  const candEndMin = Math.max(timeToMinutes(candJamSelesai), candStartMin + 1);

  const conflicts: ScheduleConflict[] = [];

  for (const other of allTasks) {
    if (candidate.id && other.id === candidate.id) continue;
    // Selaraskan dengan backend: DRAFT & DITOLAK belum dianggap penugasan aktif.
    if (other.status === 'DITOLAK' || other.status === 'DRAFT') continue;
    if (!other.tanggalMulai) continue;

    const otherStartDate = other.tanggalMulai.slice(0, 10);
    const otherEndDate = (other.tanggalSelesai || other.tanggalMulai).slice(0, 10);

    // Cek irisan tanggal
    if (!(candStartDate <= otherEndDate && otherStartDate <= candEndDate)) {
      continue;
    }

    // Cek irisan jam
    const otherJamMulai = other.jamMulai || DEFAULT_JAM_MULAI;
    const otherJamSelesai = other.jamSelesai || DEFAULT_JAM_SELESAI;
    const otherStartMin = timeToMinutes(otherJamMulai);
    const otherEndMin = Math.max(timeToMinutes(otherJamSelesai), otherStartMin + 1);

    const timeOverlaps = candStartMin < otherEndMin && otherStartMin < candEndMin;
    if (!timeOverlaps) continue;

    const overlapStartDate = candStartDate > otherStartDate ? candStartDate : otherStartDate;
    const overlapEndDate = candEndDate < otherEndDate ? candEndDate : otherEndDate;

    for (const targetPegawai of candidate.pegawaiDitugaskan) {
      const assignedInOther = (other.pegawaiDitugaskan || []).some((p) =>
        isSamePegawai(p, targetPegawai),
      );
      if (assignedInOther) {
        conflicts.push({
          pegawai: targetPegawai,
          conflictingTask: other,
          overlapStartDate,
          overlapEndDate,
          targetTimeRange: `${candJamMulai}–${candJamSelesai}`,
          conflictTimeRange: `${otherJamMulai}–${otherJamSelesai}`,
        });
      }
    }
  }

  return conflicts;
};

export const getPegawaiDinasStats = (
  pegawai: Pegawai,
  allTasks: AjuanSuratTugas[],
  refDateStr?: string,
  excludeTaskId?: string,
): PegawaiDinasStats => {
  const refDate = parseReferenceDate(refDateStr);
  const weekRange = getWeekRangeIso(refDate);
  const monthRange = getMonthRangeIso(refDate);

  let totalDinas = 0;
  let dinasMingguIni = 0;
  let dinasBulanIni = 0;

  for (const t of allTasks) {
    if (t.status === 'DITOLAK') continue;
    if (excludeTaskId && t.id === excludeTaskId) continue;
    const involved = (t.pegawaiDitugaskan || []).some((p) => isSamePegawai(p, pegawai));
    if (!involved) continue;

    totalDinas += 1;
    if (doesTaskOverlapDateRange(t, weekRange.start, weekRange.end)) {
      dinasMingguIni += 1;
    }
    if (doesTaskOverlapDateRange(t, monthRange.start, monthRange.end)) {
      dinasBulanIni += 1;
    }
  }

  return { totalDinas, dinasMingguIni, dinasBulanIni };
};

const readFileHeader = (file: File, length = 8): Promise<Uint8Array> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(new Uint8Array(reader.result));
      } else {
        reject(new Error('Gagal membaca header berkas.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca header berkas.'));
    reader.readAsArrayBuffer(file.slice(0, length));
  });

const startsWithBytes = (header: Uint8Array, signature: number[]): boolean =>
  signature.every((byte, index) => header[index] === byte);

const hasMatchingDocumentSignature = (
  extension: (typeof ALLOWED_DOC_EXTENSIONS)[number],
  header: Uint8Array,
): boolean => {
  if (extension === '.pdf') {
    return startsWithBytes(header, [0x25, 0x50, 0x44, 0x46, 0x2d]); // %PDF-
  }
  if (extension === '.doc') {
    return startsWithBytes(header, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]); // OLE2
  }
  return startsWithBytes(header, [0x50, 0x4b, 0x03, 0x04]); // ZIP/DOCX
};

export const validateDocumentFile = async (file: File): Promise<string | null> => {
  const lowerName = file.name.toLowerCase();
  const extension = ALLOWED_DOC_EXTENSIONS.find((ext) => lowerName.endsWith(ext));
  if (!extension) {
    return 'Format berkas tidak didukung. Gunakan PDF, DOC, atau DOCX.';
  }
  if (file.size > MAX_UPLOAD_FILE_BYTES) {
    return 'Ukuran berkas melebihi batas maksimal 3 MB.';
  }

  const normalizedMime = file.type.trim().toLowerCase();
  if (
    normalizedMime &&
    !GENERIC_DOC_MIME_TYPES.has(normalizedMime) &&
    !ALLOWED_DOC_MIME_TYPES[extension].includes(normalizedMime)
  ) {
    return 'Tipe MIME berkas tidak sesuai dengan ekstensinya.';
  }

  try {
    const header = await readFileHeader(file);
    if (!hasMatchingDocumentSignature(extension, header)) {
      return 'Isi berkas tidak valid atau tidak sesuai dengan format PDF, DOC, atau DOCX.';
    }
  } catch {
    return 'Berkas tidak dapat dibaca untuk validasi keamanan. Silakan pilih berkas lain.';
  }

  return null;
};

export const readFileAsDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Format pembacaan berkas tidak valid.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca berkas dokumen.'));
    reader.readAsDataURL(file);
  });

const SAFE_FILE_DATA_URL_RE =
  /^data:(?:image\/(?:png|jpeg|jpg|webp|gif)|application\/(?:pdf|msword|vnd\.openxmlformats-officedocument\.[a-z0-9.-]+|octet-stream));base64,/i;

export const isSafeFileUrl = (fileUrl?: string): fileUrl is string => {
  if (!fileUrl) return false;
  const trimmed = fileUrl.trim();
  return (
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    (trimmed.startsWith('/') && !trimmed.startsWith('//')) ||
    SAFE_FILE_DATA_URL_RE.test(trimmed)
  );
};

export const downloadFileUrl = (fileUrl?: string, fallbackName = 'dokumen.pdf'): boolean => {
  if (!isSafeFileUrl(fileUrl)) return false;

  const link = document.createElement('a');
  link.href = fileUrl.trim();
  link.download = fallbackName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  void apiService.logAuditEvent('DOWNLOAD_FILE', fallbackName);
  return true;
};

export const hasLaporan = (task: AjuanSuratTugas): boolean =>
  Boolean(
    task.fileLaporanUrl ||
      task.fileLaporanNama ||
      task.tanggalLaporan,
  );

export const downloadLaporanTugas = (task: AjuanSuratTugas): boolean => {
  const fileUrl = task.fileLaporanUrl;
  const safeNomor = (task.nomorSurat || task.id).replace(/[^a-zA-Z0-9._-]/g, '_');
  const fileName = task.fileLaporanNama || `Laporan_${safeNomor}.pdf`;
  return downloadFileUrl(fileUrl, fileName);
};

export const resolveLivePegawai = (raw: Pegawai, pegawaiList: Pegawai[]): Pegawai =>
  pegawaiList.find(
    (live) =>
      (raw.id && live.id === raw.id) ||
      (raw.nip && raw.nip !== '-' && live.nip === raw.nip),
  ) || raw;

export const getJenisDinas = (lokasi?: string): 'Daring' | 'Dalam' | 'Luar' => {
  const lower = (lokasi || '').toLowerCase();
  if (lower.includes('daring') || lower.includes('zoom') || lower.includes('online') || lower.includes('depok')) {
    return 'Daring';
  }
  if (lower.includes('pusat') || lower.includes('kantor') || lower.includes('internal') || lower.includes('bogor')) {
    return 'Dalam';
  }
  return 'Luar';
};

export const calculateTaskJP = (mulai?: string, selesai?: string): number => {
  const d1 = parseLocalDate(mulai);
  const d2 = parseLocalDate(selesai || mulai);
  if (!d1 || !d2) return 0;
  const diffDays = Math.max(Math.round((d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24)) + 1, 1);
  return diffDays * 6;
};

export interface TaskLaunchMeta {
  launchedDate: Date | null;
  launchedLabel: string | null;
  publishedDate: Date | null;
  publishedLabel: string | null;
  sortTimestamp: number;
  isNewToday: boolean;
}

const extractEpochDateFromTaskId = (id?: string): Date | null => {
  if (!id) return null;
  const match = /^(?:st|st-new|draft)-(\d{13})$/.exec(id.trim());
  if (!match) return null;
  const ms = Number(match[1]);
  if (!Number.isFinite(ms)) return null;
  const parsed = new Date(ms);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

export const getTaskLaunchMeta = (
  task: AjuanSuratTugas,
  nowDate: Date = new Date(),
): TaskLaunchMeta => {
  const firstWorkflowWithTime = (task.workflow || []).find((w) =>
    Boolean(parseTimestampWithTime(w.tanggal)),
  );
  const launchedDate =
    parseTimestampWithTime(task.createdAt) ||
    (firstWorkflowWithTime ? parseTimestampWithTime(firstWorkflowWithTime.tanggal) : null) ||
    extractEpochDateFromTaskId(task.id);

  let launchedLabel: string | null = launchedDate ? formatLaunchDateTime(launchedDate) : null;
  if (!launchedLabel && task.workflow?.[0]?.tanggal) {
    launchedLabel = formatDate(task.workflow[0].tanggal, '') || null;
  }

  let publishedDate: Date | null = null;
  if (task.status === 'SURAT_TERBIT') {
    const terbitWorkflow = (task.workflow || []).find(
      (w) => w.stage === 'SURAT_TERBIT' && Boolean(parseTimestampWithTime(w.tanggal)),
    );
    publishedDate =
      parseTimestampWithTime(task.terbitAt) ||
      (terbitWorkflow ? parseTimestampWithTime(terbitWorkflow.tanggal) : null) ||
      parseTimestampWithTime(task.ttdApprovalSignedAt || task.ttdSignedAt) ||
      parseTimestampWithTime(task.updatedAt);
  }
  const publishedLabel = publishedDate ? formatLaunchDateTime(publishedDate) : null;
  const isNewToday = Boolean(
    launchedDate && toIsoDateString(launchedDate) === toIsoDateString(nowDate),
  );
  const sortTimestamp =
    launchedDate?.getTime() ??
    publishedDate?.getTime() ??
    parseLocalDate(task.tanggalMulai)?.getTime() ??
    0;

  return {
    launchedDate,
    launchedLabel,
    publishedDate,
    publishedLabel,
    sortTimestamp,
    isNewToday,
  };
};

export const sortTasksNewestFirst = (tasks: AjuanSuratTugas[]): AjuanSuratTugas[] =>
  [...tasks].sort(
    (a, b) => getTaskLaunchMeta(b).sortTimestamp - getTaskLaunchMeta(a).sortTimestamp,
  );

export const LOCKED_ASSIGNEE_ROLES = new Set(['SUPER_ADMIN', 'APPROVAL']);

export const isPegawaiLockedFromTask = (pegawai?: { role?: string | null } | null): boolean =>
  Boolean(pegawai?.role && LOCKED_ASSIGNEE_ROLES.has(pegawai.role.trim().toUpperCase()));

export const getAssignablePegawaiList = <T extends { role?: string | null }>(list: T[]): T[] =>
  list.filter((pegawai) => !isPegawaiLockedFromTask(pegawai));

// Membuat nomor surat berikutnya yang belum dipakai, sehingga penghapusan tugas
// di tengah daftar tidak menghasilkan nomor duplikat seperti saat memakai jumlah data.
export const buildUniqueNomorSurat = (
  allTasks: Array<Pick<AjuanSuratTugas, 'nomorSurat'>>,
  buildCandidate: (sequence: number) => string,
): string => {
  const usedNumbers = new Set(
    allTasks
      .map((task) => (task.nomorSurat || '').trim().toLowerCase())
      .filter((nomor) => Boolean(nomor)),
  );

  let sequence = 1;
  let candidate = buildCandidate(sequence);
  while (usedNumbers.has(candidate.trim().toLowerCase())) {
    sequence += 1;
    candidate = buildCandidate(sequence);
  }
  return candidate;
};

export const isAdminRole = (role?: string | null): boolean =>
  Boolean(role && role.trim().toUpperCase() === 'ADMIN');

export type JenisPenugasanFilter = 'ALL' | 'INDIVIDU' | 'BERKELOMPOK';

export const isTaskBerkelompok = (
  task: Pick<AjuanSuratTugas, 'pegawaiDitugaskan' | 'kategoriTemplate'>,
): boolean => {
  const assignedCount = Array.isArray(task.pegawaiDitugaskan)
    ? task.pegawaiDitugaskan.length
    : 0;
  if (assignedCount > 1) return true;
  return task.kategoriTemplate === 'BERDUA' || task.kategoriTemplate === 'KELOMPOK';
};

export const matchesJenisPenugasanFilter = (
  task: Pick<AjuanSuratTugas, 'pegawaiDitugaskan' | 'kategoriTemplate'>,
  filter: JenisPenugasanFilter,
): boolean => {
  if (filter === 'ALL') return true;
  const berkelompok = isTaskBerkelompok(task);
  return filter === 'BERKELOMPOK' ? berkelompok : !berkelompok;
};

export interface UnitKerjaOption {
  kode: string;
  nama: string;
  label: string;
}

export const buildUnitKerjaOptions = (
  pokjas: Array<{ kode: string; nama?: string }>,
  extraUnits: Array<string | undefined | null> = [],
): UnitKerjaOption[] => {
  const source = pokjas;
  const seen = new Set<string>();
  const options: UnitKerjaOption[] = [];

  for (const item of source) {
    const kode = (item.kode || '').trim();
    if (!kode) continue;
    const key = kode.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const nama = (item.nama || '').trim();
    options.push({
      kode,
      nama,
      label: nama ? `${kode} (${nama})` : kode,
    });
  }

  for (const rawUnit of extraUnits) {
    const kode = (rawUnit || '').trim();
    if (!kode) continue;
    const key = kode.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    options.push({
      kode,
      nama: '',
      label: kode,
    });
  }

  return options;
};

export interface TaskDecisionTimeInfo {
  label: string;
  formatted: string;
}

/**
 * Mengambil label dan stempel waktu keputusan/pengajuan surat tugas (Diterima/Ditolak/Diajukan)
 * untuk ditampilkan secara konsisten di Admin, Approval, dan User.
 */
export const getTaskDecisionTimeInfo = (
  task: AjuanSuratTugas,
): TaskDecisionTimeInfo | null => {
  const wf = Array.isArray(task.workflow) ? task.workflow : [];

  if (task.status === 'SURAT_TERBIT') {
    const raw =
      task.terbitAt ||
      wf.find((w) => w.stage === 'SURAT_TERBIT' && w.tanggal)?.tanggal ||
      wf.find((w) => w.stage === 'PERSETUJUAN_PIMPINAN' && w.tanggal)?.tanggal ||
      task.updatedAt;
    const parsed = parseTimestampWithTime(raw);
    const formatted = formatLaunchDateTime(parsed);
    return formatted ? { label: 'Diterima', formatted } : null;
  }

  if (task.status === 'DITOLAK') {
    const raw =
      task.ditolakAt ||
      wf.find((w) => w.status === 'REJECTED' && w.tanggal)?.tanggal ||
      wf.find((w) => w.stage === 'PERSETUJUAN_PIMPINAN' && w.tanggal)?.tanggal ||
      task.updatedAt;
    const parsed = parseTimestampWithTime(raw);
    const formatted = formatLaunchDateTime(parsed);
    return formatted ? { label: 'Ditolak', formatted } : null;
  }

  const raw =
    wf.find((w) => w.tanggal)?.tanggal ||
    task.createdAt ||
    task.updatedAt;
  const parsed = parseTimestampWithTime(raw);
  const formatted = formatLaunchDateTime(parsed);
  return formatted ? { label: 'Diajukan', formatted } : null;
};



