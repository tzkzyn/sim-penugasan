import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  isSamePegawaiRef,
  isSafeTaskFileUrl,
  sanitizeTaskPegawaiData,
  type PegawaiScheduleRef,
} from '../../common/db-entities';
import { PrismaService, type SuratTugasEntity } from '../../prisma.service';

const LOCKED_ASSIGNEE_ROLES = new Set(['SUPER_ADMIN', 'APPROVAL']);

const normalizeUpperText = (value?: unknown): string =>
  typeof value === 'string' ? value.trim().toUpperCase() : '';

const normalizeRole = normalizeUpperText;
const normalizeStatus = normalizeUpperText;

const isAdminCaller = (callerRole?: string): boolean =>
  normalizeRole(callerRole) === 'ADMIN';

const VALID_TUGAS_STATUS = new Set([
  'DRAFT',
  'VERIFIKASI_SUBBAGIAN',
  'PERSETUJUAN_PIMPINAN',
  'SURAT_TERBIT',
  'DITOLAK',
]);

const APPROVAL_DECISION_ROLES = new Set(['APPROVAL', 'SUPER_ADMIN']);
const APPROVAL_DECISION_STATUSES = new Set(['SURAT_TERBIT', 'DITOLAK']);

const ALLOWED_STATUS_TRANSITIONS: Record<string, Set<string>> = {
  DRAFT: new Set(['VERIFIKASI_SUBBAGIAN', 'PERSETUJUAN_PIMPINAN']),
  VERIFIKASI_SUBBAGIAN: new Set([
    'DRAFT',
    'PERSETUJUAN_PIMPINAN',
    'SURAT_TERBIT',
    'DITOLAK',
  ]),
  PERSETUJUAN_PIMPINAN: new Set([
    'DRAFT',
    'VERIFIKASI_SUBBAGIAN',
    'SURAT_TERBIT',
    'DITOLAK',
  ]),
  SURAT_TERBIT: new Set([]),
  DITOLAK: new Set(['DRAFT', 'VERIFIKASI_SUBBAGIAN', 'PERSETUJUAN_PIMPINAN']),
};

const canMakeApprovalDecision = (callerRole?: string): boolean =>
  APPROVAL_DECISION_ROLES.has(normalizeRole(callerRole));

const validateStatusTransition = (
  currentStatus: string,
  nextStatus: string,
  callerRole?: string,
): void => {
  if (!nextStatus) return;

  if (currentStatus === 'SURAT_TERBIT' && nextStatus !== 'SURAT_TERBIT') {
    throw new ConflictException(
      'Surat tugas sudah berstatus SURAT_TERBIT (final) dan tidak dapat diubah statusnya.',
    );
  }

  if (nextStatus === currentStatus) return;

  if (
    callerRole &&
    APPROVAL_DECISION_STATUSES.has(nextStatus) &&
    !canMakeApprovalDecision(callerRole)
  ) {
    throw new ForbiddenException(
      'Hanya Pimpinan (Approval) atau Super Admin yang dapat mengesahkan (SURAT_TERBIT) atau menolak (DITOLAK) surat tugas.',
    );
  }

  if (
    callerRole &&
    currentStatus === 'DITOLAK' &&
    normalizeRole(callerRole) === 'APPROVAL'
  ) {
    throw new ForbiddenException(
      'Surat tugas berstatus DITOLAK harus direvisi dan dikirim ulang oleh Admin terlebih dahulu.',
    );
  }

  if (currentStatus === 'DITOLAK' && nextStatus === 'SURAT_TERBIT') {
    throw new ConflictException(
      'Surat tugas berstatus DITOLAK harus direvisi menjadi DRAFT terlebih dahulu sebelum disetujui.',
    );
  }

  const allowedTargets = ALLOWED_STATUS_TRANSITIONS[currentStatus];
  if (allowedTargets && !allowedTargets.has(nextStatus)) {
    throw new ConflictException(
      `Transisi status surat tugas dari ${currentStatus} ke ${nextStatus} tidak diizinkan.`,
    );
  }
};

const TASK_FILE_URL_FIELDS = [
  'fileLaporanUrl',
  'fileDraftUrl',
  'filePerbaikanUrl',
] as const;

const validateTaskFileUrls = (data: Record<string, unknown>): void => {
  for (const field of TASK_FILE_URL_FIELDS) {
    const val = data[field];
    if (typeof val === 'string' && !isSafeTaskFileUrl(val)) {
      throw new BadRequestException(`Skema URL pada ${field} tidak diizinkan.`);
    }
  }
};

const validateTaskDateRange = (
  mulaiRaw: unknown,
  selesaiRaw: unknown,
): void => {
  const mulai =
    typeof mulaiRaw === 'string' ? mulaiRaw.trim().slice(0, 10) : '';
  const selesai =
    typeof selesaiRaw === 'string' ? selesaiRaw.trim().slice(0, 10) : '';
  if (mulai && selesai && selesai < mulai) {
    throw new BadRequestException(
      'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.',
    );
  }
};

const toMinutes = (hhmm: unknown, fallback: number): number => {
  if (typeof hhmm !== 'string' || !hhmm.includes(':')) return fallback;
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return fallback;
  return h * 60 + m;
};

const findScheduleConflictMessage = (
  candidate: Record<string, unknown>,
  allTasks: SuratTugasEntity[],
  ignoreId?: string,
): string | null => {
  const status = normalizeStatus(candidate.status);
  if (status === 'DITOLAK' || status === 'DRAFT') return null;

  const tanggalMulai =
    typeof candidate.tanggalMulai === 'string'
      ? candidate.tanggalMulai.slice(0, 10)
      : '';
  const tanggalSelesai =
    typeof candidate.tanggalSelesai === 'string' && candidate.tanggalSelesai
      ? candidate.tanggalSelesai.slice(0, 10)
      : tanggalMulai;
  const pegawaiList = Array.isArray(candidate.pegawaiDitugaskan)
    ? (candidate.pegawaiDitugaskan as PegawaiScheduleRef[])
    : [];

  if (!tanggalMulai || pegawaiList.length === 0) return null;

  const candStartMin = toMinutes(candidate.jamMulai, 8 * 60);
  const candEndMin = Math.max(
    toMinutes(candidate.jamSelesai, 17 * 60),
    candStartMin + 1,
  );

  for (const other of allTasks) {
    if (ignoreId && other.id === ignoreId) continue;
    const otherStatus = normalizeStatus(other.status);
    if (otherStatus === 'DITOLAK' || otherStatus === 'DRAFT') continue;
    if (!other.tanggalMulai) continue;

    const otherStart = String(other.tanggalMulai).slice(0, 10);
    const otherEnd = other.tanggalSelesai
      ? String(other.tanggalSelesai).slice(0, 10)
      : otherStart;

    if (!(tanggalMulai <= otherEnd && otherStart <= tanggalSelesai)) continue;

    const otherStartMin = toMinutes(other['jamMulai'], 8 * 60);
    const otherEndMin = Math.max(
      toMinutes(other['jamSelesai'], 17 * 60),
      otherStartMin + 1,
    );
    if (!(candStartMin < otherEndMin && otherStartMin < candEndMin)) continue;

    const otherPegawai = Array.isArray(other['pegawaiDitugaskan'])
      ? (other['pegawaiDitugaskan'] as PegawaiScheduleRef[])
      : [];

    for (const p of pegawaiList) {
      if (otherPegawai.some((op) => isSamePegawaiRef(p, op))) {
        const nama = p.nama || p.nip || 'Pegawai';
        return `Bentrok jadwal: ${nama} sudah ditugaskan pada surat "${other.nomorSurat}" (${otherStart} s.d. ${otherEnd}).`;
      }
    }
  }

  return null;
};

const ensureUniqueNomorSurat = (
  nomorSuratRaw: unknown,
  allTasks: SuratTugasEntity[],
  ignoreId?: string,
): void => {
  const nomorSurat =
    typeof nomorSuratRaw === 'string' ? nomorSuratRaw.trim() : '';
  if (!nomorSurat || nomorSurat.toUpperCase().startsWith('DRAFT')) return;

  const duplicate = allTasks.find(
    (item) =>
      (!ignoreId || item.id !== ignoreId) &&
      typeof item.nomorSurat === 'string' &&
      item.nomorSurat.trim().toLowerCase() === nomorSurat.toLowerCase(),
  );
  if (duplicate) {
    throw new ConflictException(
      `Nomor surat "${nomorSurat}" sudah digunakan pada pengajuan lain.`,
    );
  }
};

@Injectable()
export class TugasService {
  constructor(private prisma: PrismaService) {}

  private async validateAssignablePegawai(
    rawPegawaiList: unknown,
  ): Promise<void> {
    if (!Array.isArray(rawPegawaiList) || rawPegawaiList.length === 0) {
      return;
    }

    const dbPegawaiList = this.prisma.pegawai?.findMany
      ? await this.prisma.pegawai.findMany()
      : [];

    for (const entry of rawPegawaiList) {
      if (!entry || typeof entry !== 'object') {
        throw new BadRequestException(
          'Data pegawai yang ditugaskan tidak valid.',
        );
      }

      const candidate = entry as PegawaiScheduleRef & { role?: unknown };
      const inlineRole = normalizeRole(candidate.role);
      if (LOCKED_ASSIGNEE_ROLES.has(inlineRole)) {
        throw new BadRequestException(
          'Akun dengan role Super Admin atau Approval terkunci dan tidak dapat diberikan surat tugas.',
        );
      }

      const matchedPegawai = dbPegawaiList.find((dbItem) =>
        isSamePegawaiRef(
          dbItem as PegawaiScheduleRef,
          candidate as PegawaiScheduleRef,
        ),
      );
      const dbRole = normalizeRole(matchedPegawai?.role);
      if (LOCKED_ASSIGNEE_ROLES.has(dbRole)) {
        throw new BadRequestException(
          'Akun dengan role Super Admin atau Approval terkunci dan tidak dapat diberikan surat tugas.',
        );
      }
    }
  }

  async findAll(
    callerRole?: string,
    viewerId?: string,
  ): Promise<SuratTugasEntity[]> {
    const rows = await this.prisma.suratTugas.findMany();
    const visibleRows =
      callerRole && !isAdminCaller(callerRole)
        ? rows.filter((row) => normalizeStatus(row.status) !== 'DRAFT')
        : rows;
    return visibleRows.map((row) =>
      sanitizeTaskPegawaiData(row, callerRole, viewerId),
    );
  }

  async findOne(
    id: string,
    callerRole?: string,
    viewerId?: string,
  ): Promise<SuratTugasEntity | null> {
    const found = await this.prisma.suratTugas.findUnique({
      where: { id },
    });
    if (!found) return null;
    if (
      normalizeStatus(found.status) === 'DRAFT' &&
      callerRole &&
      !isAdminCaller(callerRole)
    ) {
      throw new ForbiddenException(
        'Hanya Admin yang dapat mengakses surat tugas berstatus Draft.',
      );
    }
    return sanitizeTaskPegawaiData(found, callerRole, viewerId);
  }

  async create(
    data: Record<string, unknown>,
    callerRole?: string,
  ): Promise<SuratTugasEntity> {
    if (data.status !== undefined && typeof data.status !== 'string') {
      throw new BadRequestException('Status surat tugas tidak valid.');
    }
    const initialStatus = normalizeStatus(data.status);
    if (
      (data.status !== undefined && !initialStatus) ||
      (initialStatus && !VALID_TUGAS_STATUS.has(initialStatus))
    ) {
      throw new BadRequestException('Status surat tugas tidak valid.');
    }
    if (initialStatus === 'DRAFT' && callerRole && !isAdminCaller(callerRole)) {
      throw new ForbiddenException(
        'Hanya Admin yang dapat membuat surat tugas berstatus Draft.',
      );
    }
    if (
      initialStatus &&
      APPROVAL_DECISION_STATUSES.has(initialStatus) &&
      callerRole &&
      !canMakeApprovalDecision(callerRole)
    ) {
      throw new ForbiddenException(
        'Hanya Pimpinan (Approval) atau Super Admin yang dapat mengesahkan (SURAT_TERBIT) atau menolak (DITOLAK) surat tugas.',
      );
    }

    await this.validateAssignablePegawai(data.pegawaiDitugaskan);
    validateTaskFileUrls(data);
    validateTaskDateRange(data.tanggalMulai, data.tanggalSelesai);
    const existingList = await this.prisma.suratTugas.findMany();
    ensureUniqueNomorSurat(data.nomorSurat, existingList);

    const normalizedData = initialStatus
      ? { ...data, status: initialStatus }
      : data;
    const conflictMessage = findScheduleConflictMessage(
      normalizedData,
      existingList,
    );
    if (conflictMessage) {
      throw new ConflictException(conflictMessage);
    }

    const payloadToCreate = sanitizeTaskPegawaiData(normalizedData);
    const created = await this.prisma.suratTugas.create({
      data: payloadToCreate,
    });
    return sanitizeTaskPegawaiData(created, callerRole);
  }

  async update(
    id: string,
    data: Record<string, unknown>,
    callerRole?: string,
    viewerId?: string,
  ): Promise<SuratTugasEntity | null> {
    const existing = await this.prisma.suratTugas.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException('Surat tugas tidak ditemukan.');
    }

    const currentStatus = normalizeStatus(existing.status);
    if (data.status !== undefined && typeof data.status !== 'string') {
      throw new BadRequestException('Status surat tugas tidak valid.');
    }
    const nextStatus = normalizeStatus(data.status);

    if (
      callerRole &&
      !isAdminCaller(callerRole) &&
      (currentStatus === 'DRAFT' || nextStatus === 'DRAFT')
    ) {
      throw new ForbiddenException(
        'Hanya Admin yang dapat melihat atau mengubah surat tugas berstatus Draft.',
      );
    }

    if (data.pegawaiDitugaskan !== undefined) {
      await this.validateAssignablePegawai(data.pegawaiDitugaskan);
    }

    validateTaskFileUrls(data);
    validateTaskDateRange(
      data.tanggalMulai ?? existing.tanggalMulai,
      data.tanggalSelesai ?? existing.tanggalSelesai,
    );

    if (
      (data.status !== undefined && !nextStatus) ||
      (nextStatus && !VALID_TUGAS_STATUS.has(nextStatus))
    ) {
      throw new BadRequestException('Status surat tugas tidak valid.');
    }

    validateStatusTransition(currentStatus, nextStatus, callerRole);

    const effectiveStatus = nextStatus || currentStatus;
    const isEffectiveActive =
      Boolean(effectiveStatus) &&
      effectiveStatus !== 'DRAFT' &&
      effectiveStatus !== 'DITOLAK';
    const touchesScheduleOrStatus =
      Boolean(nextStatus) ||
      data.tanggalMulai !== undefined ||
      data.tanggalSelesai !== undefined ||
      data.jamMulai !== undefined ||
      data.jamSelesai !== undefined ||
      data.pegawaiDitugaskan !== undefined;
    const needsConflictCheck = isEffectiveActive && touchesScheduleOrStatus;

    const hasNomorUpdate =
      typeof data.nomorSurat === 'string' && data.nomorSurat.trim().length > 0;
    const allTasks =
      needsConflictCheck || hasNomorUpdate
        ? await this.prisma.suratTugas.findMany()
        : null;

    if (allTasks && hasNomorUpdate) {
      ensureUniqueNomorSurat(data.nomorSurat, allTasks, id);
    }

    if (needsConflictCheck && allTasks) {
      const mergedCandidate: Record<string, unknown> = {
        ...existing,
        ...data,
        status: effectiveStatus,
      };
      const conflictMessage = findScheduleConflictMessage(
        mergedCandidate,
        allTasks,
        id,
      );
      if (conflictMessage) {
        throw new ConflictException(conflictMessage);
      }
    }

    const payloadToSave: Record<string, unknown> = sanitizeTaskPegawaiData({
      ...data,
      ...(nextStatus ? { status: nextStatus } : {}),
    });
    if (
      effectiveStatus === 'SURAT_TERBIT' &&
      (typeof payloadToSave.terbitAt !== 'string' ||
        !payloadToSave.terbitAt.trim())
    ) {
      const existingTerbitAt = existing['terbitAt'];
      payloadToSave.terbitAt =
        typeof existingTerbitAt === 'string' && existingTerbitAt.trim()
          ? existingTerbitAt
          : new Date().toISOString();
    }

    if (effectiveStatus === 'SURAT_TERBIT' && !Array.isArray(data.workflow)) {
      const terbitIso =
        typeof payloadToSave.terbitAt === 'string'
          ? payloadToSave.terbitAt
          : new Date().toISOString();
      const d = new Date(terbitIso);
      const terbitLocal = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      const existingWf = Array.isArray(existing['workflow'])
        ? (existing['workflow'] as Array<Record<string, unknown>>)
        : [];
      const normalizedWf: Array<Record<string, unknown>> = existingWf.map((step) => ({
        ...step,
        label:
          step.label === 'Pengajuan Draft ST'
            ? 'Pengajuan Surat Tugas'
            : step.label,
        status: 'COMPLETED',
        tanggal:
          typeof step.tanggal === 'string' && step.tanggal.trim()
            ? step.tanggal
            : terbitLocal,
        catatan:
          typeof step.catatan === 'string' &&
          /menunggu (persetujuan|peninjauan ulang) pimpinan/i.test(step.catatan)
            ? 'Disetujui oleh Pimpinan.'
            : step.catatan,
      }));
      const nonTerbit = normalizedWf.filter((s) => s.stage !== 'SURAT_TERBIT');
      const terbitStep = normalizedWf.find((s) => s.stage === 'SURAT_TERBIT') ?? {
        stage: 'SURAT_TERBIT',
        label: 'Penerbitan Surat Resmi',
        actor: 'Tata Usaha',
        tanggal: terbitLocal,
        status: 'COMPLETED',
      };
      payloadToSave.workflow = [...nonTerbit, terbitStep];
    }

    const updated = await this.prisma.suratTugas.update({
      where: { id },
      data: payloadToSave,
    });
    return updated
      ? sanitizeTaskPegawaiData(updated, callerRole, viewerId)
      : null;
  }

  async delete(id: string, callerRole?: string): Promise<SuratTugasEntity> {
    const existing = await this.prisma.suratTugas.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException('Surat tugas tidak ditemukan.');
    }
    if (
      normalizeStatus(existing.status) === 'DRAFT' &&
      callerRole &&
      !isAdminCaller(callerRole)
    ) {
      throw new ForbiddenException(
        'Hanya Admin yang dapat menghapus surat tugas berstatus Draft.',
      );
    }
    const deleted = await this.prisma.suratTugas.delete({
      where: { id },
    });
    if (!deleted) {
      throw new NotFoundException('Surat tugas tidak ditemukan.');
    }
    return deleted;
  }
}
