import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { type PokjaEntity, PrismaService } from '../../prisma.service';

@Injectable()
export class PokjaService {
  constructor(private readonly prisma: PrismaService) {}

  findAll(): Promise<PokjaEntity[]> {
    return this.prisma.pokja.findMany();
  }

  create(body: {
    id?: string;
    kode?: string;
    nama?: string;
  }): Promise<PokjaEntity> {
    const kode = typeof body.kode === 'string' ? body.kode.trim() : '';
    const nama = typeof body.nama === 'string' ? body.nama.trim() : '';
    if (!kode || !nama) {
      throw new BadRequestException('Kode dan nama POKJA wajib diisi.');
    }
    return this.prisma.pokja.create({ data: { id: body.id, kode, nama } });
  }

  async update(
    id: string,
    body: { kode?: string; nama?: string },
  ): Promise<PokjaEntity> {
    if (body.kode !== undefined && !body.kode.trim()) {
      throw new BadRequestException('Kode POKJA tidak boleh kosong.');
    }
    if (body.nama !== undefined && !body.nama.trim()) {
      throw new BadRequestException('Nama POKJA tidak boleh kosong.');
    }
    const updated = await this.prisma.pokja.update({
      where: { id },
      data: body,
    });
    if (!updated) {
      throw new NotFoundException('Data POKJA tidak ditemukan.');
    }
    return updated;
  }

  async delete(id: string): Promise<PokjaEntity> {
    const deleted = await this.prisma.pokja.delete({ where: { id } });
    if (!deleted) {
      throw new NotFoundException('Data POKJA tidak ditemukan.');
    }
    return deleted;
  }
}
