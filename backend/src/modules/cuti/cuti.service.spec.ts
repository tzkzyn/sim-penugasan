import { BadRequestException, ConflictException } from '@nestjs/common';
import { type PengajuanCutiEntity, PrismaService } from '../../prisma.service';
import { CutiService } from './cuti.service';

const sampleCuti: PengajuanCutiEntity = {
  id: 'cuti-1',
  nama: 'Mulyadi',
  nip: '197805122002121003',
  unitKerja: 'RBI',
  jenis: 'CUTI',
  mulai: '2026-12-10',
  selesai: '2026-12-12',
  alasan: 'Urusan keluarga',
  status: 'MENUNGGU',
  tanggalPengajuan: '2026-11-23',
};

describe('CutiService', () => {
  let service: CutiService;
  let findUnique: jest.Mock;
  let createCuti: jest.Mock;
  let updateCuti: jest.Mock;

  beforeEach(() => {
    findUnique = jest.fn().mockResolvedValue(sampleCuti);
    createCuti = jest.fn((args: { data: Record<string, unknown> }) =>
      Promise.resolve({ ...sampleCuti, ...args.data }),
    );
    updateCuti = jest.fn(
      (args: { where: { id: string }; data: Record<string, unknown> }) =>
        Promise.resolve({ ...sampleCuti, ...args.data, id: args.where.id }),
    );

    const prismaMock = {
      cuti: {
        findMany: jest.fn(),
        findUnique,
        create: createCuti,
        update: updateCuti,
        delete: jest.fn(),
      },
    } as unknown as PrismaService;

    service = new CutiService(prismaMock);
  });

  it('menolak rentang tanggal terbalik dan memaksa status awal MENUNGGU', async () => {
    await expect(
      service.create({
        nama: 'Mulyadi',
        nip: '197805122002121003',
        mulai: '2026-12-12',
        selesai: '2026-12-10',
        alasan: 'Cuti',
      }),
    ).rejects.toThrow(BadRequestException);

    const created = await service.create({
      nama: 'Mulyadi',
      nip: '197805122002121003',
      mulai: '2026-12-10',
      selesai: '2026-12-11',
      alasan: 'Cuti tahunan',
      status: 'DISETUJUI',
    });
    expect(created.status).toBe('MENUNGGU');
  });

  it('menolak status enum ilegal dan mengunci status final DISETUJUI/DITOLAK', async () => {
    await expect(
      service.update('cuti-1', { status: 'ILEGAL' }),
    ).rejects.toThrow(BadRequestException);

    findUnique.mockResolvedValueOnce({ ...sampleCuti, status: 'DISETUJUI' });
    await expect(
      service.update('cuti-1', { status: 'DITOLAK' }),
    ).rejects.toThrow(ConflictException);

    findUnique.mockResolvedValueOnce({ ...sampleCuti, status: 'MENUNGGU' });
    const approved = await service.update('cuti-1', { status: 'DISETUJUI' });
    expect(approved.status).toBe('DISETUJUI');
  });
});
