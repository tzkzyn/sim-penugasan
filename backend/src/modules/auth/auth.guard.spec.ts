import {
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../../prisma.service';
import { IS_PUBLIC_KEY } from './auth.controller';
import { AuthGuard } from './auth.guard';
import { signJwt } from './crypto.util';

interface TestRequest {
  path: string;
  headers: Record<string, string | undefined>;
  socket: { remoteAddress?: string };
  user?: unknown;
}

const makeContext = (req: TestRequest): ExecutionContext =>
  ({
    switchToHttp: () => ({
      getRequest: () => req,
    }),
    getHandler: () => ({}),
    getClass: () => ({}),
  }) as unknown as ExecutionContext;

describe('AuthGuard', () => {
  const originalSecret = process.env.JWT_SECRET;
  let guard: AuthGuard;
  let reflector: { getAllAndOverride: jest.Mock };
  let findUnique: jest.Mock;

  const makeToken = (tokenVersion = 1) =>
    signJwt({
      sub: 'peg-04',
      role: 'ADMIN',
      nama: 'Mulyadi',
      tokenVersion,
    });

  const makeReq = (token?: string): TestRequest => ({
    path: '/api/tugas',
    headers: token
      ? { cookie: `sim_penugasan_token=${encodeURIComponent(token)}` }
      : {},
    socket: {},
  });

  beforeEach(() => {
    process.env.JWT_SECRET = 'secret-guard-test-0123456789abcdef';
    reflector = {
      getAllAndOverride: jest.fn((key: string) =>
        key === IS_PUBLIC_KEY ? false : undefined,
      ),
    };
    findUnique = jest.fn();
    guard = new AuthGuard(
      reflector as unknown as Reflector,
      { pegawai: { findUnique } } as unknown as PrismaService,
    );
  });

  afterAll(() => {
    if (originalSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalSecret;
  });

  it('menolak request tanpa token', async () => {
    await expect(guard.canActivate(makeContext(makeReq()))).rejects.toThrow(
      UnauthorizedException,
    );
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('menerima token valid dan memakai role terbaru dari database', async () => {
    const req = makeReq(makeToken());
    findUnique.mockResolvedValue({
      id: 'peg-04',
      nama: 'Mulyadi',
      role: 'ADMIN',
      tokenVersion: 1,
    });

    await expect(guard.canActivate(makeContext(req))).resolves.toBe(true);
    expect(req.user).toMatchObject({ sub: 'peg-04', role: 'ADMIN' });
  });

  it('menolak akun yang role login-nya telah dicabut', async () => {
    findUnique.mockResolvedValue({
      id: 'peg-04',
      nama: 'Mulyadi',
      role: 'PEGAWAI',
      tokenVersion: 1,
    });
    await expect(
      guard.canActivate(makeContext(makeReq(makeToken()))),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('menolak token dengan tokenVersion lama', async () => {
    findUnique.mockResolvedValue({
      id: 'peg-04',
      nama: 'Mulyadi',
      role: 'ADMIN',
      tokenVersion: 2,
    });
    await expect(
      guard.canActivate(makeContext(makeReq(makeToken(1)))),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('menolak role yang tidak diizinkan pada endpoint terproteksi', async () => {
    reflector.getAllAndOverride.mockImplementation((key: string) => {
      if (key === IS_PUBLIC_KEY) return false;
      if (key === 'roles') return ['SUPER_ADMIN'];
      return undefined;
    });
    findUnique.mockResolvedValue({
      id: 'peg-04',
      nama: 'Mulyadi',
      role: 'ADMIN',
      tokenVersion: 1,
    });
    await expect(
      guard.canActivate(makeContext(makeReq(makeToken()))),
    ).rejects.toThrow(ForbiddenException);
  });

  it('melewati pengecekan untuk endpoint publik', async () => {
    reflector.getAllAndOverride.mockImplementation((key: string) =>
      key === IS_PUBLIC_KEY ? true : undefined,
    );
    await expect(guard.canActivate(makeContext(makeReq()))).resolves.toBe(
      true,
    );
    expect(findUnique).not.toHaveBeenCalled();
  });
});
