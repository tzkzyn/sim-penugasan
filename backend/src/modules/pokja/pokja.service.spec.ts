import { BadRequestException, NotFoundException } from '@nestjs/common';
import { type PokjaEntity, PrismaService } from '../../prisma.service';
import { PokjaService } from './pokja.service';

const samplePokja: PokjaEntity = {
  id: 'pokja-1',
  kode: 'RBI',
  nama: 'Rekayasa Bangunan',
};

describe('PokjaService', () => {
  let service: PokjaService;
  let updatePokja: jest.Mock;
  let deletePokja: jest.Mock;

  beforeEach(() => {
    updatePokja = jest.fn(
      (args: { where: { id: string }; data: Partial<PokjaEntity> }) =>
        Promise.resolve({ ...samplePokja, ...args.data, id: args.where.id }),
    );
    deletePokja = jest.fn().mockResolvedValue(samplePokja);

    const prismaMock = {
      pokja: {
        findMany: jest.fn().mockResolvedValue([samplePokja]),
        create: jest.fn(
          (args: { data: { id?: string; kode: string; nama: string } }) =>
            Promise.resolve({
              id: args.data.id || 'pokja-new',
              kode: args.data.kode,
              nama: args.data.nama,
            }),
        ),
        update: updatePokja,
        delete: deletePokja,
      },
    } as unknown as PrismaService;

    service = new PokjaService(prismaMock);
  });

  it('menolak create dan update saat kode atau nama kosong', async () => {
    expect(() => service.create({ kode: '', nama: 'Test' })).toThrow(
      BadRequestException,
    );
    expect(() => service.create({ kode: 'PKJ', nama: '   ' })).toThrow(
      BadRequestException,
    );

    await expect(service.update('pokja-1', { kode: '   ' })).rejects.toThrow(
      BadRequestException,
    );
    await expect(service.update('pokja-1', { nama: '   ' })).rejects.toThrow(
      BadRequestException,
    );
  });

  it('melempar 404 saat data POKJA tidak ditemukan pada update/delete', async () => {
    updatePokja.mockResolvedValueOnce(null);
    await expect(service.update('missing', { nama: 'Baru' })).rejects.toThrow(
      NotFoundException,
    );

    deletePokja.mockResolvedValueOnce(null);
    await expect(service.delete('missing')).rejects.toThrow(NotFoundException);
  });
});
