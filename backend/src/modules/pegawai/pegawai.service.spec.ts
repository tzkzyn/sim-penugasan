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
  role: 'PEGAWAI',
};

describe('PegawaiService', () => {
  let service: PegawaiService;
  let findManyPegawai: jest.Mock;
  let findUniquePegawai: jest.Mock;
  let findManyTasks: jest.Mock;
  let updatePegawai: jest.Mock;
  let deletePegawai: jest.Mock;

  beforeEach(() => {
    findManyPegawai = jest.fn().mockResolvedValue([samplePegawai]);
    findUniquePegawai = jest.fn().mockResolvedValue(samplePegawai);
    findManyTasks = jest.fn().mockResolvedValue([]);
    updatePegawai = jest.fn().mockResolvedValue(samplePegawai);
    deletePegawai = jest.fn().mockResolvedValue(samplePegawai);

    const prismaMock = {
      pegawai: {
        findMany: findManyPegawai,
        findUnique: findUniquePegawai,
        create: jest.fn(),
        update: updatePegawai,
        delete: deletePegawai,
      },
      suratTugas: {
        findMany: findManyTasks,
      },
    } as unknown as PrismaService;

    service = new PegawaiService(prismaMock);
  });

  it('menjaga minimal 1 Super Admin aktif saat ubah role atau hapus, namun mengizinkan jika ada >= 2 Super Admin', async () => {
    const superAdmin1: PegawaiEntity = {
      ...samplePegawai,
      id: 'peg-01',
      role: 'SUPER_ADMIN',
    };
    const superAdmin2: PegawaiEntity = {
      ...samplePegawai,
      id: 'peg-02',
      role: 'SUPER_ADMIN',
    };

    findUniquePegawai.mockResolvedValueOnce(superAdmin1);
    findManyPegawai.mockResolvedValueOnce([superAdmin1]);
    await expect(service.delete('peg-01')).rejects.toThrow(BadRequestException);

    findUniquePegawai.mockResolvedValueOnce(superAdmin1);
    findManyPegawai.mockResolvedValueOnce([superAdmin1]);
    await expect(service.update('peg-01', { role: 'ADMIN' })).rejects.toThrow(
      BadRequestException,
    );

    findUniquePegawai.mockResolvedValueOnce(superAdmin1);
    findManyPegawai.mockResolvedValueOnce([superAdmin1, superAdmin2]);
    await expect(
      service.update('peg-01', { role: 'ADMIN' }),
    ).resolves.toBeDefined();

    findUniquePegawai.mockResolvedValueOnce(null);
    await expect(service.delete('peg-missing')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('mengabaikan tokenVersion yang dikirim dari body update', async () => {
    await service.update('peg-04', { nama: 'Nama Baru', tokenVersion: 999 });

    expect(updatePegawai).toHaveBeenCalledWith({
      where: { id: 'peg-04' },
      data: { nama: 'Nama Baru' },
    });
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
