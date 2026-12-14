import {
  BadRequestException,
  HttpException,
  HttpStatus,
  UnauthorizedException,
} from '@nestjs/common';
import { type PegawaiEntity, PrismaService } from '../../prisma.service';
import { buildPegawaiRepository } from '../../common/pegawai.repo';
import { AuthService } from './auth.service';
import {
  assertJwtSecretConfigured,
  hashPassword,
  signJwt,
  verifyJwt,
  verifyPassword,
} from './crypto.util';

const samplePegawai: PegawaiEntity = {
  id: 'peg-04',
  nama: 'Drs. H. Mulyadi, M.Si.',
  nip: '197805122002121003',
  unitKerja: 'RBI',
  jabatan: 'Kepala Subbagian',
  username: 'mulyadi',
  role: 'ADMIN',
};

describe('AuthService & crypto.util', () => {
  let service: AuthService;
  let verifyCredentials: jest.Mock;
  let verifyPasswordById: jest.Mock;
  let updatePegawai: jest.Mock;

  beforeEach(() => {
    verifyCredentials = jest.fn();
    verifyPasswordById = jest.fn();
    updatePegawai = jest.fn();

    const prismaMock = {
      pegawai: {
        verifyCredentials,
        verifyPasswordById,
        update: updatePegawai,
      },
    } as unknown as PrismaService;

    service = new AuthService(prismaMock);
  });

  it('menghash dan memverifikasi password dengan scrypt serta menandatangani JWT', () => {
    const hashed = hashPassword('rahasia123');
    expect(hashed.startsWith('scrypt:')).toBe(true);
    expect(verifyPassword('rahasia123', hashed)).toBe(true);
    expect(verifyPassword('salah', hashed)).toBe(false);

    const token = signJwt({
      sub: samplePegawai.id,
      role: samplePegawai.role,
      unitKerja: samplePegawai.unitKerja,
      nama: samplePegawai.nama,
    });
    const decoded = verifyJwt(token);
    expect(decoded?.sub).toBe('peg-04');
    expect(verifyJwt(`${token}tampered`)).toBeNull();

    const emptySubToken = signJwt({
      sub: '   ',
      role: 'ADMIN',
      unitKerja: 'RBI',
      nama: 'Anonim',
    });
    expect(verifyJwt(emptySubToken)).toBeNull();
  });

  it('mengunci percobaan login gagal sebanyak 3 kali dengan status 429', async () => {
    verifyCredentials.mockResolvedValue(null);

    for (let i = 0; i < 3; i += 1) {
      await expect(service.login('mulyadi', 'salah')).rejects.toThrow(
        UnauthorizedException,
      );
    }

    await expect(service.login('mulyadi', 'password123')).rejects.toMatchObject(
      {
        status: HttpStatus.TOO_MANY_REQUESTS,
      } as Partial<HttpException>,
    );
  });

  it('menghapus kunci rate limit saat login berhasil sebelum batas tercapai', async () => {
    verifyCredentials
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(samplePegawai);

    await expect(service.login('mulyadi', 'salah')).rejects.toThrow(
      UnauthorizedException,
    );

    const success = await service.login('mulyadi', 'password123');
    expect(success.token).toBeTruthy();
    expect(success.user.id).toBe('peg-04');
  });

  it('mengisolasi lockout per IP+akun dan membatasi brute-force lintas akun dari IP yang sama', async () => {
    verifyCredentials.mockResolvedValue(null);

    for (let i = 0; i < 3; i += 1) {
      await expect(
        service.login('mulyadi', 'salah', '10.0.0.1'),
      ).rejects.toThrow(UnauthorizedException);
    }

    await expect(
      service.login('mulyadi', 'password123', '10.0.0.1'),
    ).rejects.toMatchObject({
      status: HttpStatus.TOO_MANY_REQUESTS,
    } as Partial<HttpException>);

    verifyCredentials.mockResolvedValueOnce(samplePegawai);
    const fromOtherIp = await service.login(
      'mulyadi',
      'password123',
      '10.0.0.2',
    );
    expect(fromOtherIp.user.id).toBe('peg-04');

    verifyCredentials.mockResolvedValue(null);
    for (let i = 0; i < 15; i += 1) {
      await expect(
        service.login(`user-${i}`, 'salah', '10.0.0.99'),
      ).rejects.toThrow(UnauthorizedException);
    }

    await expect(
      service.login('user-baru', 'password123', '10.0.0.99'),
    ).rejects.toMatchObject({
      status: HttpStatus.TOO_MANY_REQUESTS,
    } as Partial<HttpException>);
  });

  it('tidak menggusur entri lockout aktif saat cache percobaan login penuh', async () => {
    verifyCredentials.mockResolvedValue(null);
    let fakeNow = 1_700_000_000_000;
    const nowSpy = jest.spyOn(Date, 'now').mockImplementation(() => fakeNow);

    try {
      for (let i = 0; i < 3; i += 1) {
        await expect(
          service.login('korban', 'salah', '10.20.0.1'),
        ).rejects.toThrow(UnauthorizedException);
      }

      await expect(
        service.login('korban', 'password123', '10.20.0.1'),
      ).rejects.toMatchObject({
        status: HttpStatus.TOO_MANY_REQUESTS,
      } as Partial<HttpException>);

      // Banjiri lebih dari MAX_ATTEMPT_CACHE_SIZE (500) entri dengan IP & identifier berbeda
      for (let i = 0; i < 550; i += 1) {
        const ip = `10.21.${Math.floor(i / 200)}.${(i % 200) + 1}`;
        await expect(service.login(`acak-${i}`, 'salah', ip)).rejects.toThrow(
          UnauthorizedException,
        );
      }

      // Lockout aktif milik korban harus tetap bertahan dan belum tergantikan
      await expect(
        service.login('korban', 'password123', '10.20.0.1'),
      ).rejects.toMatchObject({
        status: HttpStatus.TOO_MANY_REQUESTS,
      } as Partial<HttpException>);

      // Setelah durasi lockout 30 detik berlalu, login kembali diizinkan
      fakeNow += 31_000;
      verifyCredentials.mockResolvedValueOnce(samplePegawai);
      const recovered = await service.login(
        'korban',
        'password123',
        '10.20.0.1',
      );
      expect(recovered.user.id).toBe('peg-04');
    } finally {
      nowSpy.mockRestore();
    }
  });

  it('menolak login menggunakan nama lengkap dan hanya mengizinkan username/NIP/email', async () => {
    const repo = buildPegawaiRepository(
      {
        ensureInitialized: jest.fn().mockResolvedValue(undefined),
        getSql: () => null,
        backendRoot: '/tmp/non-existent-auth-test-dir',
      },
      () => [
        {
          ...samplePegawai,
          email: 'mulyadi@pemda.go.id',
          password: hashPassword('password123'),
        },
      ],
      () => {},
      () => {},
    );

    await expect(
      repo.verifyCredentials('Drs. H. Mulyadi, M.Si.', 'password123'),
    ).resolves.toBeNull();
    const byUsername = await repo.verifyCredentials('mulyadi', 'password123');
    expect(byUsername?.id).toBe('peg-04');
    const byNip = await repo.verifyCredentials(
      '197805122002121003',
      'password123',
    );
    expect(byNip?.id).toBe('peg-04');
  });

  it('memvalidasi password lama dan panjang minimal saat changeCredentials', async () => {
    await expect(
      service.changeCredentials('peg-04', {
        username: 'mulyadi',
        currentPassword: 'old',
        newPassword: '123',
      }),
    ).rejects.toThrow(BadRequestException);

    verifyPasswordById.mockResolvedValue(false);
    await expect(
      service.changeCredentials('peg-04', {
        username: 'mulyadi',
        currentPassword: 'wrong',
        newPassword: 'passwordbaru',
      }),
    ).rejects.toThrow(UnauthorizedException);

    verifyPasswordById.mockResolvedValue(true);
    updatePegawai.mockResolvedValue({
      ...samplePegawai,
      username: 'mulyadi.baru',
    });
    const updated = await service.changeCredentials('peg-04', {
      username: 'mulyadi.baru',
      currentPassword: 'password123',
      newPassword: 'passwordbaru',
    });
    expect(updated.success).toBe(true);
    expect(updated.user.username).toBe('mulyadi.baru');
  });
});

describe('konfigurasi JWT_SECRET', () => {
  const originalSecret = process.env.JWT_SECRET;
  const originalNodeEnv = process.env.NODE_ENV;
  const setEnv = (key: 'JWT_SECRET' | 'NODE_ENV', value?: string) => {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  };

  afterEach(() => {
    setEnv('JWT_SECRET', originalSecret);
    setEnv('NODE_ENV', originalNodeEnv);
  });

  const payload = {
    sub: 'peg-04',
    role: 'ADMIN',
    unitKerja: 'RBI',
    nama: 'Drs. H. Mulyadi, M.Si.',
  };

  it('production tanpa JWT_SECRET melempar error pada assert, signJwt, dan verifyJwt', () => {
    setEnv('NODE_ENV', 'production');
    setEnv('JWT_SECRET', undefined);
    expect(() => assertJwtSecretConfigured()).toThrow(/JWT_SECRET/);
    expect(() => signJwt(payload)).toThrow(/JWT_SECRET/);
    expect(() => verifyJwt('a.b.c')).toThrow(/JWT_SECRET/);
  });

  it('production dengan JWT_SECRET hanya spasi dianggap kosong', () => {
    setEnv('NODE_ENV', 'production');
    setEnv('JWT_SECRET', '   ');
    expect(() => assertJwtSecretConfigured()).toThrow(/JWT_SECRET/);
  });

  it('production dengan JWT_SECRET terisi berjalan normal', () => {
    setEnv('NODE_ENV', 'production');
    setEnv('JWT_SECRET', 'secret-uji-production');
    expect(() => assertJwtSecretConfigured()).not.toThrow();
    expect(verifyJwt(signJwt(payload))?.sub).toBe('peg-04');
  });

  it('token yang ditandatangani secret lain ditolak', () => {
    setEnv('NODE_ENV', 'production');
    setEnv('JWT_SECRET', 'secret-pertama');
    const token = signJwt(payload);
    setEnv('JWT_SECRET', 'secret-kedua');
    expect(verifyJwt(token)).toBeNull();
  });

  it('non-production tanpa JWT_SECRET tetap memakai fallback dev', () => {
    setEnv('NODE_ENV', 'development');
    setEnv('JWT_SECRET', undefined);
    expect(() => assertJwtSecretConfigured()).not.toThrow();
    expect(verifyJwt(signJwt(payload))?.sub).toBe('peg-04');
  });

  it('menolak password plaintext pada mode production dan auto-upgrade hash scrypt pada non-production', async () => {
    setEnv('NODE_ENV', 'production');
    expect(verifyPassword('password123', 'password123')).toBe(false);

    const prodRepo = buildPegawaiRepository(
      {
        ensureInitialized: jest.fn().mockResolvedValue(undefined),
        getSql: () => null,
        backendRoot: '/tmp/non-existent-auth-test-dir',
      },
      () => [],
      () => {},
      () => {},
    );
    await expect(
      prodRepo.create({
        data: {
          nama: 'Pegawai Baru',
          nip: '199001012020011001',
          jabatan: 'Staf',
          username: 'baru',
          role: 'ADMIN',
        },
      }),
    ).rejects.toThrow(BadRequestException);

    setEnv('NODE_ENV', 'development');
    const mutableList: PegawaiEntity[] = [
      {
        ...samplePegawai,
        id: 'peg-prefix',
        username: 'budi.k',
        email: 'budi@pemda.go.id',
        password: 'password123',
      },
      {
        ...samplePegawai,
        id: 'peg-exact',
        nip: '199901012020011002',
        username: 'budi',
        email: 'budi.exact@pemda.go.id',
        password: 'password123',
      },
      {
        ...samplePegawai,
        id: 'peg-nopass',
        nip: '199901012020011003',
        username: 'nopass',
        password: '',
      },
    ];
    const saveMock = jest.fn();
    const devRepo = buildPegawaiRepository(
      {
        ensureInitialized: jest.fn().mockResolvedValue(undefined),
        getSql: () => null,
        backendRoot: '/tmp/non-existent-auth-test-dir',
      },
      () => mutableList,
      () => {},
      saveMock,
    );

    const exactUser = await devRepo.verifyCredentials('budi', 'password123');
    expect(exactUser?.id).toBe('peg-exact');
    expect(mutableList[1].password?.startsWith('scrypt:')).toBe(true);
    expect(saveMock).toHaveBeenCalled();

    await expect(
      devRepo.verifyCredentials('nopass', 'password123'),
    ).resolves.toBeNull();
  });
});
