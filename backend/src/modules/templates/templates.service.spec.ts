import { BadRequestException } from '@nestjs/common';
import { PrismaService, type TemplateSuratEntity } from '../../prisma.service';
import { TemplatesService } from './templates.service';

describe('TemplatesService', () => {
  let service: TemplatesService;
  let createTpl: jest.Mock;
  let findMany: jest.Mock;

  beforeEach(() => {
    createTpl = jest.fn((args: { data: Record<string, unknown> }) =>
      Promise.resolve({ id: 'tpl-1', ...args.data }),
    );
    findMany = jest.fn().mockResolvedValue([
      {
        id: 'tpl-1',
        namaTemplate: 'Surat Tugas',
        kategoriTemplate: 'INDIVIDU',
        kontenHtml: '<p>Isi</p>',
        fileDocxDataUrl: 'data:application/octet-stream;base64,AAAA',
        sertakanKopResmi: true,
        dibuatOleh: 'Approval',
        diperbaruiPada: '2026-11-23',
        aktif: true,
      } satisfies TemplateSuratEntity,
    ]);

    const prismaMock = {
      templateSurat: {
        findMany,
        findUnique: jest.fn(),
        create: createTpl,
        update: jest.fn(),
        delete: jest.fn(),
      },
    } as unknown as PrismaService;

    service = new TemplatesService(prismaMock);
  });

  it('menolak nama kosong dan kategori template tidak valid', () => {
    expect(() =>
      service.create({ namaTemplate: '   ', kategoriTemplate: 'INDIVIDU' }),
    ).toThrow(BadRequestException);

    expect(() =>
      service.create({ namaTemplate: 'Valid', kategoriTemplate: 'ASAL' }),
    ).toThrow(BadRequestException);
  });

  it('menghapus tag dan atribut XSS berbahaya di kontenHtml', async () => {
    const created = await service.create({
      namaTemplate: 'Template Uji',
      kategoriTemplate: 'INDIVIDU',
      kontenHtml:
        '<div onclick="hack()">Halo</div><script>alert(1)</script><iframe src="https://evil.test"></iframe><a href="javascript:alert(2)">Tautan</a>',
    });

    expect(created.kontenHtml).not.toContain('<script');
    expect(created.kontenHtml).not.toContain('<iframe');
    expect(created.kontenHtml).not.toContain('onclick');
    expect(created.kontenHtml).not.toContain('javascript:');
  });

  it('menyembunyikan fileDocxDataUrl pada findAll namun mempertahankan hasFileDocx', async () => {
    const list = await service.findAll();
    expect(list).toHaveLength(1);
    expect(list[0].hasFileDocx).toBe(true);
    expect(list[0].fileDocxDataUrl).toBeUndefined();
  });

  it('menolak update namaTemplate spasi kosong dan melempar 404 saat delete ID tidak ada', async () => {
    await expect(
      service.update('tpl-1', { namaTemplate: '   ' }),
    ).rejects.toThrow(BadRequestException);

    await expect(service.delete('tpl-missing')).rejects.toThrow(
      'Template surat tidak ditemukan.',
    );
  });
});
