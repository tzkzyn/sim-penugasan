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

  private async resolveViewerContext(
    role?: string,
    viewerId?: string,
  ): Promise<{ id?: string; nip?: string } | undefined> {
    if (!role || role.toUpperCase() !== 'USER' || !viewerId) {
      return undefined;
    }
    const peg = this.prisma.pegawai?.findUnique
      ? await this.prisma.pegawai.findUnique({ where: { id: viewerId } })
      : null;
    return {
      id: viewerId,
      nip: peg?.nip,
    };
  }

  private async assertOwnership(
    id: string,
    allowedRole?: string,
    viewerId?: string,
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
    if (allowedRole?.toUpperCase() === 'USER' && viewerId) {
      const viewer = await this.resolveViewerContext(allowedRole, viewerId);
      const matchesUser =
        (viewer?.id && existing.targetUserId === viewer.id) ||
        (viewer?.nip && existing.targetNip === viewer.nip);
      if (!matchesUser) {
        throw new ForbiddenException(
          'Anda tidak memiliki akses ke notifikasi pegawai lain.',
        );
      }
    }
  }

  async findAll(role: string, viewerId?: string): Promise<NotifikasiEntity[]> {
    const viewer = await this.resolveViewerContext(role, viewerId);
    return this.prisma.notifikasi.findMany(role, viewer);
  }

  create(body: Partial<NotifikasiEntity>): Promise<NotifikasiEntity> {
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (!title) {
      throw new BadRequestException('Judul notifikasi wajib diisi.');
    }
    return this.prisma.notifikasi.create({ data: { ...body, title } });
  }

  async markAllRead(role: string, viewerId?: string): Promise<{ ok: true }> {
    const viewer = await this.resolveViewerContext(role, viewerId);
    await this.prisma.notifikasi.markAllRead(role, viewer);
    return { ok: true };
  }

  async updateReadStatus(
    id: string,
    unread?: boolean,
    allowedRole?: string,
    viewerId?: string,
  ): Promise<NotifikasiEntity> {
    await this.assertOwnership(id, allowedRole, viewerId);
    const updated = await this.prisma.notifikasi.update({
      where: { id },
      data: { unread },
    });
    if (!updated) {
      throw new NotFoundException('Notifikasi tidak ditemukan.');
    }
    return updated;
  }

  async delete(
    id: string,
    allowedRole?: string,
    viewerId?: string,
  ): Promise<{ ok: true }> {
    await this.assertOwnership(id, allowedRole, viewerId);
    const ok = await this.prisma.notifikasi.delete({ where: { id } });
    if (!ok) {
      throw new NotFoundException('Notifikasi tidak ditemukan.');
    }
    return { ok: true };
  }

  async clearAll(role: string, viewerId?: string): Promise<{ ok: true }> {
    const viewer = await this.resolveViewerContext(role, viewerId);
    await this.prisma.notifikasi.clearAll(role, viewer);
    return { ok: true };
  }
}
