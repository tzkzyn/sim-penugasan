import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  type PegawaiEntity,
  type PengajuanCutiEntity,
  PrismaService,
} from '../../prisma.service';
import { type AuthTokenPayload } from '../auth/crypto.util';

const VALID_CUTI_STATUS = new Set(['MENUNGGU', 'DISETUJUI', 'DITOLAK']);
const PRIVILEGED_CUTI_ROLES = new Set(['SUPER_ADMIN', 'ADMIN', 'APPROVAL']);

const BULAN_SHORT_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

const formatCutiNotifTime = (): string => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
};

const formatReadableCutiTime = (now: Date = new Date()): string => {
  const dd = String(now.getDate()).padStart(2, '0');
  const mmm = BULAN_SHORT_ID[now.getMonth()] || 'Jan';
  const yyyy = now.getFullYear();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${dd} ${mmm} ${yyyy}, ${hh}:${mm} WIB`;
};

@Injectable()
export class CutiService {
  constructor(private readonly prisma: PrismaService) {}

  async resolveCallerPegawai(userId?: string): Promise<PegawaiEntity | null> {
    if (!userId || !this.prisma.pegawai?.findUnique) return null;
    return this.prisma.pegawai.findUnique({ where: { id: userId } });
  }

  private matchesCaller(
    item: PengajuanCutiEntity,
    caller: AuthTokenPayload,
    callerPeg: PegawaiEntity | null,
  ): boolean {
    const callerNip = (callerPeg?.nip || '').trim();
    if (callerNip && callerNip !== '-' && item.nip.trim() === callerNip) {
      return true;
    }
    const callerNama = (callerPeg?.nama || caller.nama || '')
      .trim()
      .toLowerCase();
    return Boolean(callerNama && item.nama.trim().toLowerCase() === callerNama);
  }

  async findAll(): Promise<PengajuanCutiEntity[]> {
    return this.prisma.cuti.findMany();
  }

  async findAllForCaller(
    caller?: AuthTokenPayload,
  ): Promise<PengajuanCutiEntity[]> {
    const role = (caller?.role || '').trim().toUpperCase();
    if (!caller || PRIVILEGED_CUTI_ROLES.has(role)) {
      return this.findAll();
    }
    const [all, callerPeg] = await Promise.all([
      this.findAll(),
      this.resolveCallerPegawai(caller.sub),
    ]);
    return all.filter((item) => this.matchesCaller(item, caller, callerPeg));
  }

  async findOne(id: string): Promise<PengajuanCutiEntity> {
    const found = await this.prisma.cuti.findUnique({ where: { id } });
    if (!found) {
      throw new NotFoundException('Data pengajuan cuti tidak ditemukan.');
    }
    return found;
  }

  async findOneForCaller(
    id: string,
    caller?: AuthTokenPayload,
  ): Promise<PengajuanCutiEntity> {
    const found = await this.findOne(id);
    const role = (caller?.role || '').trim().toUpperCase();
    if (!caller || PRIVILEGED_CUTI_ROLES.has(role)) {
      return found;
    }
    const callerPeg = await this.resolveCallerPegawai(caller.sub);
    if (!this.matchesCaller(found, caller, callerPeg)) {
      throw new ForbiddenException(
        'Anda hanya dapat melihat data pengajuan izin/cuti milik sendiri.',
      );
    }
    return found;
  }

  async create(data: Record<string, unknown>): Promise<PengajuanCutiEntity> {
    const nama = typeof data.nama === 'string' ? data.nama.trim() : '';
    const nip = typeof data.nip === 'string' ? data.nip.trim() : '';
    const mulai = typeof data.mulai === 'string' ? data.mulai.trim() : '';
    const selesai = typeof data.selesai === 'string' ? data.selesai.trim() : '';
    const alasan = typeof data.alasan === 'string' ? data.alasan.trim() : '';

    if (!nama || !nip) {
      throw new BadRequestException('Identitas pegawai pengaju wajib diisi.');
    }
    if (!mulai || !selesai) {
      throw new BadRequestException('Tanggal mulai dan selesai wajib diisi.');
    }
    if (selesai < mulai) {
      throw new BadRequestException(
        'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.',
      );
    }
    if (!alasan) {
      throw new BadRequestException('Alasan pengajuan wajib diisi.');
    }

    const created = await this.prisma.cuti.create({
      data: {
        ...data,
        status: 'MENUNGGU',
        disetujuiOleh: undefined,
        disetujuiPada: undefined,
        catatanPenolakan: undefined,
      },
    });

    const jenisLabel =
      typeof data.jenis === 'string' && data.jenis.trim()
        ? data.jenis.trim()
        : 'Izin/Cuti';
    const waktuLabel = formatReadableCutiTime();
    await this.emitSafeNotification(
      'ADMIN',
      'Pengajuan Izin/Cuti Baru',
      `${nama} mengajukan ${jenisLabel} (${mulai} s/d ${selesai}) pada ${waktuLabel}.`,
      'ABSENSI',
    );
    await this.emitSafeNotification(
      'APPROVAL',
      'Pengajuan Izin/Cuti Menunggu Persetujuan',
      `${nama} mengajukan ${jenisLabel} (${mulai} s/d ${selesai}) pada ${waktuLabel}.`,
      'ABSENSI',
    );

    return created;
  }

  private async emitSafeNotification(
    targetRole: string,
    title: string,
    desc: string,
    category: string,
  ): Promise<void> {
    try {
      if (!this.prisma.notifikasi?.create) return;
      await this.prisma.notifikasi.create({
        data: {
          targetRole,
          title,
          desc,
          time: formatCutiNotifTime(),
          unread: true,
          category,
        },
      });
    } catch {
      // Jangan gagalkan operasi utama jika notifikasi gagal dicatat
    }
  }

  async update(
    id: string,
    data: Record<string, unknown>,
  ): Promise<PengajuanCutiEntity> {
    const existing = await this.prisma.cuti.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Data pengajuan cuti tidak ditemukan.');
    }

    const nextMulai =
      typeof data.mulai === 'string' && data.mulai.trim()
        ? data.mulai.trim()
        : existing.mulai;
    const nextSelesai =
      typeof data.selesai === 'string' && data.selesai.trim()
        ? data.selesai.trim()
        : existing.selesai;
    if (nextSelesai < nextMulai) {
      throw new BadRequestException(
        'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.',
      );
    }

    const nextStatus =
      typeof data.status === 'string' ? data.status.trim() : undefined;
    if (nextStatus && !VALID_CUTI_STATUS.has(nextStatus)) {
      throw new BadRequestException('Status pengajuan cuti tidak valid.');
    }
    if (
      nextStatus &&
      (existing.status === 'DISETUJUI' || existing.status === 'DITOLAK') &&
      nextStatus !== existing.status
    ) {
      throw new ConflictException(
        `Pengajuan ini sudah berstatus final (${existing.status}) dan tidak dapat diubah lagi.`,
      );
    }

    const updated = await this.prisma.cuti.update({ where: { id }, data });
    if (!updated) {
      throw new NotFoundException('Data pengajuan cuti tidak ditemukan.');
    }

    if (nextStatus && nextStatus !== existing.status) {
      const statusLabel = nextStatus === 'DISETUJUI' ? 'Disetujui' : 'Ditolak';
      const jenisLabel = existing.jenis || 'Izin/Cuti';
      const waktuLabel = formatReadableCutiTime();
      await this.emitSafeNotification(
        'USER',
        `Pengajuan ${jenisLabel} ${statusLabel}`,
        `Pengajuan ${jenisLabel} atas nama ${existing.nama} (${existing.mulai} s/d ${existing.selesai}) telah ${statusLabel.toLowerCase()} pada ${waktuLabel}.`,
        'ABSENSI',
      );
    }

    return updated;
  }

  async delete(id: string): Promise<PengajuanCutiEntity> {
    const deleted = await this.prisma.cuti.delete({ where: { id } });
    if (!deleted) {
      throw new NotFoundException('Data pengajuan cuti tidak ditemukan.');
    }
    return deleted;
  }
}
