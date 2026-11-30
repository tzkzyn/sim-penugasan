import { ForbiddenException } from '@nestjs/common';
import { isSafeAvatarUrl } from '../../common/db-entities';
import { type PegawaiEntity } from '../../prisma.service';
import { type AuthenticatedRequest } from '../auth/auth.guard';
import { PegawaiController } from './pegawai.controller';
import { PegawaiService } from './pegawai.service';

describe('PegawaiController', () => {
  let controller: PegawaiController;
  let findAllMock: jest.Mock;
  let findOneMock: jest.Mock;
  let updateMock: jest.Mock;

  beforeEach(() => {
    findAllMock = jest.fn().mockResolvedValue([
      {
        id: 'peg-02',
        nama: 'Admin Operasional',
        nip: '198503122010011002',
        unitKerja: 'RBI',
        jabatan: 'Administrator',
        pangkatGolongan: 'Penata / III/c',
        telepon: '081234567891',
        email: 'admin@pemda.go.id',
        username: 'admin',
        role: 'ADMIN',
      },
      {
        id: 'peg-04',
        nama: 'Mulyadi',
        nip: '197805122002121003',
        unitKerja: 'RBI',
        jabatan: 'Kepala Subbagian',
        pangkatGolongan: 'Pembina / IV/a',
        telepon: '081299990000',
        email: 'mulyadi@pemda.go.id',
        username: 'mulyadi',
        role: 'USER',
      },
    ]);
    findOneMock = jest.fn().mockResolvedValue({
      id: 'peg-04',
      nama: 'Mulyadi',
      nip: '197805122002121003',
      unitKerja: 'RBI',
      jabatan: 'Kepala Subbagian',
      role: 'USER',
    });
    updateMock = jest.fn((_id: string, data: Partial<PegawaiEntity>) =>
      Promise.resolve({
        id: 'peg-04',
        nama: 'Mulyadi',
        nip: '197805122002121003',
        unitKerja: 'RBI',
        jabatan: 'Kepala Subbagian',
        role: 'USER',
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

  it('menyaring NIP, email, telepon, pangkat, dan username pegawai lain untuk role USER dan memblokir GET /pegawai/:id milik orang lain', async () => {
    const userReq = {
      user: { sub: 'peg-04', role: 'USER', unitKerja: 'RBI', nama: 'Mulyadi' },
    } as unknown as AuthenticatedRequest;

    const listForUser = await controller.getPegawai(userReq);
    const other = listForUser.find((p) => p.id === 'peg-02');
    const self = listForUser.find((p) => p.id === 'peg-04');

    expect(other?.nip).toBe('-');
    expect(other?.email).toBeUndefined();
    expect(other?.telepon).toBeUndefined();
    expect(other?.pangkatGolongan).toBeUndefined();
    expect(other?.username).toBeUndefined();

    expect(self?.nip).toBe('197805122002121003');
    expect(self?.email).toBe('mulyadi@pemda.go.id');
    expect(self?.telepon).toBe('081299990000');

    expect(() => controller.getPegawaiById('peg-02', userReq)).toThrow(
      ForbiddenException,
    );
    await expect(
      controller.getPegawaiById('peg-04', userReq),
    ).resolves.toMatchObject({
      id: 'peg-04',
    });

    const adminReq = {
      user: { sub: 'peg-02', role: 'ADMIN', unitKerja: 'RBI', nama: 'Admin' },
    } as unknown as AuthenticatedRequest;
    const listForAdmin = await controller.getPegawai(adminReq);
    expect(listForAdmin.find((p) => p.id === 'peg-04')?.email).toBe(
      'mulyadi@pemda.go.id',
    );
  });

  it('memblokir non-SuperAdmin memperbarui akun pegawai lain (IDOR)', () => {
    const req = {
      user: { sub: 'peg-04', role: 'USER', unitKerja: 'RBI', nama: 'Mulyadi' },
    } as unknown as AuthenticatedRequest;

    expect(() =>
      controller.updatePegawai('peg-05', { telepon: '081234' }, req),
    ).toThrow(ForbiddenException);
  });

  it('menyaring field sensitif agar non-SuperAdmin tidak bisa eskalasi role saat update profil sendiri', async () => {
    const req = {
      user: { sub: 'peg-04', role: 'USER', unitKerja: 'RBI', nama: 'Mulyadi' },
    } as unknown as AuthenticatedRequest;

    await controller.updatePegawai(
      'peg-04',
      {
        telepon: '081299990000',
        role: 'SUPER_ADMIN',
        jabatan: 'Direktur Palsu',
        nip: '000000',
        password: 'hacked',
      },
      req,
    );

    expect(updateMock).toHaveBeenCalledWith('peg-04', {
      telepon: '081299990000',
    });
  });

  it('mengizinkan SuperAdmin memperbarui seluruh field pegawai', async () => {
    const req = {
      user: {
        sub: 'peg-01',
        role: 'SUPER_ADMIN',
        unitKerja: 'RBI',
        nama: 'Taryadi',
      },
    } as unknown as AuthenticatedRequest;

    await controller.updatePegawai(
      'peg-04',
      { role: 'ADMIN', jabatan: 'Admin Baru' },
      req,
    );

    expect(updateMock).toHaveBeenCalledWith('peg-04', {
      role: 'ADMIN',
      jabatan: 'Admin Baru',
    });
  });

  it('memvalidasi protokol URL foto avatar yang aman', () => {
    expect(isSafeAvatarUrl('/kp-26-sim-penugasan/pp-navbar-2.jpg')).toBe(true);
    expect(isSafeAvatarUrl('https://example.com/avatar.png')).toBe(true);
    expect(isSafeAvatarUrl('data:image/png;base64,AAAA')).toBe(true);
    expect(isSafeAvatarUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeAvatarUrl('data:text/html,<script>alert(1)</script>')).toBe(
      false,
    );
    expect(isSafeAvatarUrl('//evil.example/a.png')).toBe(false);
  });
});
