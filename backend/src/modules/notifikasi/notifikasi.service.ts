import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { type NotifikasiEntity, PrismaService } from '../../prisma.service';

@Injectable()
export class NotifikasiService {
  constructor(private readonly prisma: PrismaService) {}

  private async assertOwnership(
    id: string,
    allowedRole?: string,
  ): Promise<void> {
    const existing = await this.prisma.notifikasi.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Notifikasi tidak ditemukan.');
    }
    if (
      allowedRole &&
      existing.targetRole.toUpperCase() !== allowedRole.toUpperCase()
    ) {
      throw new ForbiddenException(
        'Anda tidak memiliki akses ke notifikasi role ini.',
      );
    }
  }

  findAll(role?: string): Promise<NotifikasiEntity[]> {
    return this.prisma.notifikasi.findMany(role);
  }

  create(body: Partial<NotifikasiEntity>): Promise<NotifikasiEntity> {
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (!title) {
      throw new BadRequestException('Judul notifikasi wajib diisi.');
    }
    return this.prisma.notifikasi.create({ data: { ...body, title } });
  }

  async markAllRead(role?: string): Promise<{ ok: true }> {
    await this.prisma.notifikasi.markAllRead(role);
    return { ok: true };
  }

  async updateReadStatus(
    id: string,
    unread?: boolean,
    allowedRole?: string,
  ): Promise<NotifikasiEntity> {
    await this.assertOwnership(id, allowedRole);
    const updated = await this.prisma.notifikasi.update({
      where: { id },
      data: { unread },
    });
    if (!updated) {
      throw new NotFoundException('Notifikasi tidak ditemukan.');
    }
    return updated;
  }

  async delete(id: string, allowedRole?: string): Promise<{ ok: true }> {
    await this.assertOwnership(id, allowedRole);
    const ok = await this.prisma.notifikasi.delete({ where: { id } });
    if (!ok) {
      throw new NotFoundException('Notifikasi tidak ditemukan.');
    }
    return { ok: true };
  }

  async clearAll(role?: string): Promise<{ ok: true }> {
    await this.prisma.notifikasi.clearAll(role);
    return { ok: true };
  }
}
