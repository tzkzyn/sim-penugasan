import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { type PegawaiEntity, PrismaService } from '../../prisma.service';
import { PegawaiService } from './pegawai.service';

const samplePegawai: PegawaiEntity = {
  id: 'peg-04',
  nama: 'Drs. H. Mulyadi, M.Si.',
  nip: '197805122002121003',
  unitKerja: 'RBI',
  jabatan: 'Kepala Subbagian',
  role: 'USER',
};

describe('PegawaiService', () => {
  let service: PegawaiService;
  let findUniquePegawai: jest.Mock;
  let findManyTasks: jest.Mock;
  let deletePegawai: jest.Mock;

  beforeEach(() => {
    findUniquePegawai = jest.fn().mockResolvedValue(samplePegawai);
    findManyTasks = jest.fn().mockResolvedValue([]);
    deletePegawai = jest.fn().mockResolvedValue(samplePegawai);

    const prismaMock = {
      pegawai: {
        findMany: jest.fn(),
        findUnique: findUniquePegawai,
        create: jest.fn(),
        update: jest.fn(),
        delete: deletePegawai,
      },
      suratTugas: {
        findMany: findManyTasks,
      },
    } as unknown as PrismaService;

    service = new PegawaiService(prismaMock);
  });

  it('menolak penghapusan akun root admin peg-01 dan pegawai tidak ditemukan', async () => {
    await expect(service.delete('peg-01')).rejects.toThrow(BadRequestException);
    await expect(service.update('peg-01', { role: 'USER' })).rejects.toThrow(
      BadRequestException,
    );

    findUniquePegawai.mockResolvedValueOnce(null);
    await expect(service.delete('peg-missing')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('menolak penghapusan pegawai yang masih memiliki tugas aktif SURAT_TERBIT', async () => {
    findManyTasks.mockResolvedValueOnce([
      {
        id: 'st-1',
        status: 'SURAT_TERBIT',
        pegawaiDitugaskan: [
          {
            id: 'legacy-mulyadi',
            nip: '197805122002121003',
            nama: 'Drs. H. Mulyadi, M.Si.',
          },
        ],
      },
    ]);

    await expect(service.delete('peg-04')).rejects.toThrow(ConflictException);
    expect(deletePegawai).not.toHaveBeenCalled();
  });

  it('mengizinkan penghapusan jika tugas pegawai hanya berstatus DITOLAK atau kosong', async () => {
    findManyTasks.mockResolvedValueOnce([
      {
        id: 'st-2',
        status: 'DITOLAK',
        pegawaiDitugaskan: [{ id: 'peg-04', nama: 'Drs. H. Mulyadi, M.Si.' }],
      },
    ]);

    const removed = await service.delete('peg-04');
    expect(removed.id).toBe('peg-04');
    expect(deletePegawai).toHaveBeenCalledWith({ where: { id: 'peg-04' } });
  });
});
