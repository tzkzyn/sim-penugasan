import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { resolveTrustProxySetting } from './common/proxy-config.util';

describe('AppController', () => {
  let appController: AppController;

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [AppService],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  describe('root', () => {
    it('should return "Hello World!"', () => {
      expect(appController.getHello()).toBe('Hello World!');
    });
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
