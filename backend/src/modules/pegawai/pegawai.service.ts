import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  type AuditActor,
  isSamePegawaiRef,
  type PegawaiScheduleRef,
} from '../../common/db-entities';
import { type PegawaiEntity, PrismaService } from '../../prisma.service';

@Injectable()
export class PegawaiService {
  constructor(private readonly prisma: PrismaService) {}

  findAll(): Promise<PegawaiEntity[]> {
    return this.prisma.pegawai.findMany();
  }

  async findOne(id: string): Promise<PegawaiEntity> {
    const found = await this.prisma.pegawai.findUnique({ where: { id } });
    if (!found) {
      throw new NotFoundException('Data pegawai tidak ditemukan.');
    }
    return found;
  }

  async create(
    data: Partial<PegawaiEntity>,
    actor?: AuditActor,
  ): Promise<PegawaiEntity> {
    const created = await this.prisma.pegawai.create({ data });
    void this.prisma.auditLog?.record({
      actorId: actor?.id,
      actorNama: actor?.nama,
      actorRole: actor?.role,
      action: 'PEGAWAI_CREATED',
      targetType: 'PEGAWAI',
      targetId: created.id,
      detail: `Menambah pegawai "${created.nama}" (${created.nip}) dengan role ${created.role}.`,
    });
    return created;
  }

  async createBulk(items: Partial<PegawaiEntity>[], actor?: AuditActor) {
    const result = await this.prisma.pegawai.createBulk({ items });
    void this.prisma.auditLog?.record({
      actorId: actor?.id,
      actorNama: actor?.nama,
      actorRole: actor?.role,
      action: 'PEGAWAI_BULK_IMPORTED',
      targetType: 'PEGAWAI',
      detail: `Import Excel pegawai: ${result.inserted.length} berhasil, ${result.skipped.length} dilewati.`,
    });
    return result;
  }

  async update(
    id: string,
    data: Partial<PegawaiEntity>,
    actor?: AuditActor,
  ): Promise<PegawaiEntity> {
    const safeData: Partial<PegawaiEntity> = { ...data };
    delete safeData.tokenVersion;

    if (
      safeData.role !== undefined &&
      safeData.role.trim().toUpperCase() !== 'SUPER_ADMIN'
    ) {
      const existing = await this.prisma.pegawai.findUnique({ where: { id } });
      if (existing?.role === 'SUPER_ADMIN') {
        const allPegawai = await this.prisma.pegawai.findMany();
        const superAdminCount = allPegawai.filter(
          (p) => p.role === 'SUPER_ADMIN',
        ).length;
        if (superAdminCount <= 1) {
          throw new BadRequestException(
            'Minimal harus ada 1 akun Super Admin aktif. Tambahkan Super Admin lain terlebih dahulu sebelum mengubah role ini.',
          );
        }
      }
    }
    const updated = await this.prisma.pegawai.update({
      where: { id },
      data: safeData,
    });
    void this.prisma.auditLog?.record({
      actorId: actor?.id,
      actorNama: actor?.nama,
      actorRole: actor?.role,
      action: 'PEGAWAI_UPDATED',
      targetType: 'PEGAWAI',
      targetId: updated.id,
      detail: `Memperbarui data/akun pegawai "${updated.nama}" (role: ${updated.role}).`,
    });
    return updated;
  }

  async delete(id: string, actor?: AuditActor): Promise<PegawaiEntity> {
    const existing = await this.prisma.pegawai.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Data pegawai tidak ditemukan.');
    }
    if (existing.role === 'SUPER_ADMIN') {
      const allPegawai = await this.prisma.pegawai.findMany();
      const superAdminCount = allPegawai.filter(
        (p) => p.role === 'SUPER_ADMIN',
      ).length;
      if (superAdminCount <= 1) {
        throw new BadRequestException(
          'Minimal harus ada 1 akun Super Admin aktif. Tambahkan Super Admin lain terlebih dahulu sebelum menghapus akun ini.',
        );
      }
    }
    const allTasks = await this.prisma.suratTugas.findMany();
    const activeCount = allTasks.filter(
      (t) =>
        t.status === 'SURAT_TERBIT' &&
        Array.isArray(t.pegawaiDitugaskan) &&
        (t.pegawaiDitugaskan as PegawaiScheduleRef[]).some((assigned) =>
          isSamePegawaiRef(assigned, existing),
        ),
    ).length;
    if (activeCount > 0) {
      throw new ConflictException(
        `Pegawai "${existing.nama}" masih memiliki ${activeCount} tugas aktif (SURAT_TERBIT) dan tidak dapat dihapus.`,
      );
    }
    const deleted = await this.prisma.pegawai.delete({ where: { id } });
    void this.prisma.auditLog?.record({
      actorId: actor?.id,
      actorNama: actor?.nama,
      actorRole: actor?.role,
      action: 'PEGAWAI_DELETED',
      targetType: 'PEGAWAI',
      targetId: deleted.id,
      detail: `Menghapus pegawai "${deleted.nama}" (${deleted.nip}).`,
    });
    return deleted;
  }
}
