import { type Request, type Response } from 'express';
import { type AuthenticatedRequest } from './auth.guard';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

const sampleUser = {
  id: 'peg-04',
  nama: 'Mulyadi',
  nip: '197805122002121003',
  jabatan: 'Kepala Subbagian',
  username: 'mulyadi',
  role: 'ADMIN',
};

describe('AuthController', () => {
  let controller: AuthController;
  let login: jest.Mock;
  let getSessionUser: jest.Mock;
  let changeCredentials: jest.Mock;
  let verifyCaptcha: jest.Mock;
  let res: { cookie: jest.Mock; clearCookie: jest.Mock };

  beforeEach(() => {
    login = jest.fn();
    getSessionUser = jest.fn();
    changeCredentials = jest.fn();
    verifyCaptcha = jest.fn().mockReturnValue(true);
    controller = new AuthController({
      login,
      getSessionUser,
      changeCredentials,
      verifyCaptcha,
    } as unknown as AuthService);
    res = { cookie: jest.fn(), clearCookie: jest.fn() };
  });

  it('menyimpan token di cookie httpOnly dan tidak mengembalikannya di body login', async () => {
    login.mockResolvedValue({
      message: 'Login berhasil',
      token: 'jwt-token',
      user: sampleUser,
    });

    const result = await controller.login(
      { ip: '127.0.0.1', socket: {} } as Request,
      res as unknown as Response,
      {
        identifier: 'mulyadi',
        password: 'rahasia123',
        captchaId: 'captcha-1',
        captchaAnswer: 'abcde',
      },
    );

    expect(res.cookie).toHaveBeenCalledWith(
      'sim_penugasan_token',
      'jwt-token',
      expect.objectContaining({
        httpOnly: true,
        sameSite: 'lax',
        path: '/api',
      }),
    );
    expect(result).toEqual({ message: 'Login berhasil', user: sampleUser });
    expect(result).not.toHaveProperty('token');
  });

  it('menolak login jika CAPTCHA tidak valid', async () => {
    verifyCaptcha.mockReturnValueOnce(false);

    await expect(
      controller.login(
        { ip: '127.0.0.1', socket: {} } as Request,
        res as unknown as Response,
        {
          identifier: 'mulyadi',
          password: 'rahasia123',
          captchaId: 'captcha-salah',
          captchaAnswer: 'salah',
        },
      ),
    ).rejects.toThrow('CAPTCHA');
    expect(login).not.toHaveBeenCalled();
  });

  it('mengembalikan user sesi dari /auth/me', async () => {
    getSessionUser.mockResolvedValue(sampleUser);

    const result = await controller.me({
      user: { sub: 'peg-04' },
    } as unknown as AuthenticatedRequest);

    expect(getSessionUser).toHaveBeenCalledWith('peg-04');
    expect(result).toEqual({ user: sampleUser });
  });

  it('memperbarui cookie dan tidak mengembalikan token saat ganti kredensial', async () => {
    changeCredentials.mockResolvedValue({
      success: true,
      message: 'Kredensial berhasil diperbarui.',
      token: 'jwt-baru',
      user: sampleUser,
    });

    const result = await controller.changeCredentials(
      { user: { sub: 'peg-04' } } as unknown as AuthenticatedRequest,
      res as unknown as Response,
      {
        username: 'mulyadi',
        currentPassword: 'rahasia123',
        newPassword: 'rahasia456',
      },
    );

    expect(res.cookie).toHaveBeenCalledWith(
      'sim_penugasan_token',
      'jwt-baru',
      expect.objectContaining({ httpOnly: true, path: '/api' }),
    );
    expect(result).toEqual({
      success: true,
      message: 'Kredensial berhasil diperbarui.',
      user: sampleUser,
    });
    expect(result).not.toHaveProperty('token');
  });
});
