import { ForbiddenException } from '@nestjs/common';
import { type PegawaiEntity } from '../../prisma.service';
import { type AuthenticatedRequest } from '../auth/auth.guard';
import { PegawaiController } from './pegawai.controller';
import { PegawaiService } from './pegawai.service';

describe('PegawaiController', () => {
  let controller: PegawaiController;
  let findAllMock: jest.Mock;
  let findOneMock: jest.Mock;
  let updateMock: jest.Mock;

  const adminPegawai: PegawaiEntity = {
    id: 'peg-02',
    nama: 'Admin Operasional',
    nip: '198503122010011002',
    pangkat: 'Penata',
    golongan: 'III/c',
    jabatan: 'Administrator',
    username: 'admin',
    role: 'ADMIN',
  };

  const pegawai: PegawaiEntity = {
    id: 'peg-04',
    nama: 'Mulyadi',
    nip: '197805122002121003',
    pangkat: 'Pembina',
    golongan: 'IV/a',
    jabatan: 'Kepala Subbagian',
    username: 'mulyadi',
    role: 'PEGAWAI',
  };

  beforeEach(() => {
    findAllMock = jest.fn().mockResolvedValue([adminPegawai, pegawai]);
    findOneMock = jest.fn().mockResolvedValue(pegawai);
    updateMock = jest.fn((_id: string, data: Partial<PegawaiEntity>) =>
      Promise.resolve({
        ...pegawai,
        ...data,
      }),
    );

    const serviceMock = {
      findAll: findAllMock,
      findOne: findOneMock,
      create: jest.fn(),
      update: updateMock,
      delete: jest.fn(),
    } as unknown as PegawaiService;

    controller = new PegawaiController(serviceMock);
  });

  it('menyaring NIP, pangkat, golongan, dan username pegawai lain untuk role PEGAWAI serta memblokir GET /pegawai/:id milik orang lain', async () => {
    const userReq = {
      user: { sub: 'peg-04', role: 'PEGAWAI', nama: 'Mulyadi' },
    } as unknown as AuthenticatedRequest;

    const listForUser = await controller.getPegawai(userReq);
    const other = listForUser.find((p) => p.id === 'peg-02');
    const self = listForUser.find((p) => p.id === 'peg-04');

    expect(other?.nip).toBe('-');
    expect(other?.pangkat).toBeUndefined();
    expect(other?.golongan).toBeUndefined();
    expect(other?.username).toBeUndefined();

    expect(self?.nip).toBe('197805122002121003');
    expect(self?.pangkat).toBe('Pembina');
    expect(self?.golongan).toBe('IV/a');
    expect(self?.username).toBe('mulyadi');

    expect(() => controller.getPegawaiById('peg-02', userReq)).toThrow(
      ForbiddenException,
    );
    await expect(
      controller.getPegawaiById('peg-04', userReq),
    ).resolves.toMatchObject({
      id: 'peg-04',
    });

    const adminReq = {
      user: { sub: 'peg-02', role: 'ADMIN', nama: 'Admin' },
    } as unknown as AuthenticatedRequest;
    const listForAdmin = await controller.getPegawai(adminReq);
    expect(listForAdmin.find((p) => p.id === 'peg-04')).toMatchObject({
      pangkat: 'Pembina',
      golongan: 'IV/a',
      username: 'mulyadi',
    });
  });

  it('memblokir non-SuperAdmin memperbarui akun pegawai lain (IDOR)', () => {
    const req = {
      user: { sub: 'peg-04', role: 'PEGAWAI', nama: 'Mulyadi' },
    } as unknown as AuthenticatedRequest;

    expect(() =>
      controller.updatePegawai('peg-02', { pangkat: 'Penata' }, req),
    ).toThrow(ForbiddenException);
  });

  it('menyaring field sensitif agar non-SuperAdmin tidak bisa eskalasi role saat update profil sendiri', async () => {
    const req = {
      user: { sub: 'peg-04', role: 'PEGAWAI', nama: 'Mulyadi' },
    } as unknown as AuthenticatedRequest;

    await controller.updatePegawai(
      'peg-04',
      {
        nama: 'Mulyadi Baru',
        pangkat: 'Penata',
        golongan: 'III/c',
        role: 'SUPER_ADMIN',
        jabatan: 'Direktur Palsu',
        nip: '000000',
        username: 'hacker',
        password: 'hacked',
      },
      req,
    );

    expect(updateMock).toHaveBeenCalledWith(
      'peg-04',
      {
        nama: 'Mulyadi Baru',
        pangkat: 'Penata',
        golongan: 'III/c',
      },
      { id: 'peg-04', nama: 'Mulyadi', role: 'PEGAWAI' },
    );
  });

  it('mengizinkan SuperAdmin memperbarui seluruh field pegawai', async () => {
    const req = {
      user: {
        sub: 'peg-01',
        role: 'SUPER_ADMIN',
        nama: 'Taryadi',
      },
    } as unknown as AuthenticatedRequest;

    await controller.updatePegawai(
      'peg-04',
      { role: 'ADMIN', jabatan: 'Admin Baru' },
      req,
    );

    expect(updateMock).toHaveBeenCalledWith(
      'peg-04',
      {
        role: 'ADMIN',
        jabatan: 'Admin Baru',
      },
      { id: 'peg-01', nama: 'Taryadi', role: 'SUPER_ADMIN' },
    );
  });
});
