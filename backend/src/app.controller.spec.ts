import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { resolveTrustProxySetting } from './common/proxy-config.util';
import { PrismaService } from './prisma.service';

describe('AppController', () => {
  let appController: AppController;
  let recordAudit: jest.Mock;

  beforeEach(async () => {
    recordAudit = jest.fn().mockResolvedValue(undefined);
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [
        AppService,
        {
          provide: PrismaService,
          useValue: {
            auditLog: {
              findMany: jest.fn().mockResolvedValue([]),
              record: recordAudit,
            },
          },
        },
      ],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  describe('root', () => {
    it('should return "Hello World!"', () => {
      expect(appController.getHello()).toBe('Hello World!');
    });
  });

  it('mencatat event audit ekspor dengan aktor dari token', async () => {
    await expect(
      appController.recordAuditEvent(
        { action: 'EXPORT_DATA', detail: 'Rekap penugasan' },
        {
          user: {
            sub: 'peg-01',
            nama: 'Taryadi',
            role: 'SUPER_ADMIN',
            iat: 0,
            exp: 9999999999,
          },
          ip: '127.0.0.1',
        } as never,
      ),
    ).resolves.toEqual({ success: true });

    expect(recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: 'peg-01',
        actorNama: 'Taryadi',
        actorRole: 'SUPER_ADMIN',
        action: 'EXPORT_DATA',
        targetType: 'EXPORT',
      }),
    );
  });

  it('menolak aksi audit yang tidak dikenal', async () => {
    await expect(
      appController.recordAuditEvent(
        { action: 'DELETE_EVERYTHING' },
        { user: { sub: 'peg-01', role: 'SUPER_ADMIN' }, ip: '127.0.0.1' } as never,
      ),
    ).rejects.toThrow(BadRequestException);
    expect(recordAudit).not.toHaveBeenCalled();
  });
});

describe('resolveTrustProxySetting', () => {
  it('menonaktifkan trust proxy secara bawaan ketika kosong atau falsy', () => {
    expect(resolveTrustProxySetting(undefined)).toBe(false);
    expect(resolveTrustProxySetting('')).toBe(false);
    expect(resolveTrustProxySetting('   ')).toBe(false);
    expect(resolveTrustProxySetting('false')).toBe(false);
    expect(resolveTrustProxySetting('0')).toBe(false);
    expect(resolveTrustProxySetting('off')).toBe(false);
    expect(resolveTrustProxySetting('no')).toBe(false);
  });

  it('mengembalikan 1 hop untuk nilai boolean truthy agar aman di balik 1 reverse proxy', () => {
    expect(resolveTrustProxySetting('true')).toBe(1);
    expect(resolveTrustProxySetting(' TRUE ')).toBe(1);
    expect(resolveTrustProxySetting('yes')).toBe(1);
    expect(resolveTrustProxySetting('on')).toBe(1);
  });

  it('menerima jumlah hop bilangan bulat positif dalam batas wajar', () => {
    expect(resolveTrustProxySetting('1')).toBe(1);
    expect(resolveTrustProxySetting('2')).toBe(2);
    expect(resolveTrustProxySetting(' 3 ')).toBe(3);
  });

  it('menolak nilai negatif, nol, atau string acak', () => {
    expect(resolveTrustProxySetting('-1')).toBe(false);
    expect(resolveTrustProxySetting('999')).toBe(false);
    expect(resolveTrustProxySetting('1.5')).toBe(false);
    expect(resolveTrustProxySetting('nginx')).toBe(false);
  });
});
