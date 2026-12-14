import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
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

  create(data: Partial<PegawaiEntity>): Promise<PegawaiEntity> {
    return this.prisma.pegawai.create({ data });
  }

  async update(
    id: string,
    data: Partial<PegawaiEntity>,
  ): Promise<PegawaiEntity> {
    if (
      data.role !== undefined &&
      data.role.trim().toUpperCase() !== 'SUPER_ADMIN'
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
    return this.prisma.pegawai.update({ where: { id }, data });
  }

  async delete(id: string): Promise<PegawaiEntity> {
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
    return this.prisma.pegawai.delete({ where: { id } });
  }
}
