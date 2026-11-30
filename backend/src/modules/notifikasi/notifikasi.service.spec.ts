import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { type NotifikasiEntity, PrismaService } from '../../prisma.service';
import { NotifikasiService } from './notifikasi.service';

const adminNotif: NotifikasiEntity = {
  id: 'notif-1',
  targetRole: 'ADMIN',
  title: 'Ajuan Baru',
  desc: 'Ada ajuan baru',
  time: 'Baru saja',
  unread: true,
  category: 'TUGAS',
};

describe('NotifikasiService', () => {
  let service: NotifikasiService;
  let findUnique: jest.Mock;
  let updateNotif: jest.Mock;
  let deleteNotif: jest.Mock;

  beforeEach(() => {
    findUnique = jest.fn().mockResolvedValue(adminNotif);
    updateNotif = jest.fn().mockResolvedValue({ ...adminNotif, unread: false });
    deleteNotif = jest.fn().mockResolvedValue(true);

    const prismaMock = {
      notifikasi: {
        findMany: jest.fn(),
        findUnique,
        create: jest.fn((args: { data: Partial<NotifikasiEntity> }) =>
          Promise.resolve({ ...adminNotif, ...args.data }),
        ),
        markAllRead: jest.fn(),
        update: updateNotif,
        delete: deleteNotif,
        clearAll: jest.fn(),
      },
    } as unknown as PrismaService;

    service = new NotifikasiService(prismaMock);
  });

  it('menolak pembuatan notifikasi dengan judul kosong', () => {
    expect(() => service.create({ title: '   ' })).toThrow(BadRequestException);
  });

  it('memblokir akses IDOR lintas role dan mengembalikan 404 jika notifikasi tidak ada', async () => {
    await expect(
      service.updateReadStatus('notif-1', false, 'USER'),
    ).rejects.toThrow(ForbiddenException);

    await expect(service.delete('notif-1', 'USER')).rejects.toThrow(
      ForbiddenException,
    );

    findUnique.mockResolvedValueOnce(null);
    await expect(
      service.updateReadStatus('notif-missing', false, 'ADMIN'),
    ).rejects.toThrow(NotFoundException);
  });

  it('mengizinkan pembaruan dan penghapusan notifikasi oleh role pemiliknya', async () => {
    const updated = await service.updateReadStatus('notif-1', false, 'ADMIN');
    expect(updated.unread).toBe(false);

    const deleted = await service.delete('notif-1', 'ADMIN');
    expect(deleted.ok).toBe(true);
  });
});
