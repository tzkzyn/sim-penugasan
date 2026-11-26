import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService, type TemplateSuratEntity } from '../../prisma.service';

const VALID_KATEGORI_TEMPLATE = new Set(['INDIVIDU', 'BERDUA', 'KELOMPOK']);

const sanitizeTemplateHtmlServer = (rawHtml: string): string =>
  rawHtml
    .replace(
      /<(script|iframe|object|embed|svg|math|base|form)[^>]*>[\s\S]*?<\/\1>/gi,
      '',
    )
    .replace(/<(script|iframe|object|embed|svg|math|base|form)[^>]*\/?>/gi, '')
    .replace(/\s+on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(
      /(href|src|action|formaction)\s*=\s*(['"])\s*(?:javascript|vbscript|data:text\/html)[^'"]*\2/gi,
      '$1=$2#$2',
    );

const sanitizeTemplatePayload = (
  data: Record<string, unknown>,
  requireName: boolean,
): Record<string, unknown> => {
  const sanitized = { ...data };
  if (sanitized.namaTemplate !== undefined || requireName) {
    const nama =
      typeof sanitized.namaTemplate === 'string'
        ? sanitized.namaTemplate.trim()
        : '';
    if (!nama) {
      throw new BadRequestException(
        requireName
          ? 'Nama template wajib diisi.'
          : 'Nama template tidak boleh kosong.',
      );
    }
    sanitized.namaTemplate = nama;
  }
  if (
    typeof sanitized.kategoriTemplate === 'string' &&
    !VALID_KATEGORI_TEMPLATE.has(sanitized.kategoriTemplate)
  ) {
    throw new BadRequestException('Kategori template tidak valid.');
  }
  if (typeof sanitized.kontenHtml === 'string') {
    sanitized.kontenHtml = sanitizeTemplateHtmlServer(sanitized.kontenHtml);
  }
  return sanitized;
};

@Injectable()
export class TemplatesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(): Promise<TemplateSuratEntity[]> {
    const list = await this.prisma.templateSurat.findMany();
    return list.map((item) => {
      const hasFileDocx = Boolean(item.fileDocxDataUrl || item.hasFileDocx);
      const copy: TemplateSuratEntity = { ...item, hasFileDocx };
      delete copy.fileDocxDataUrl;
      return copy;
    });
  }

  async findOne(id: string): Promise<TemplateSuratEntity> {
    const found = await this.prisma.templateSurat.findUnique({ where: { id } });
    if (!found) {
      throw new NotFoundException('Template surat tidak ditemukan.');
    }
    return found;
  }

  create(data: Record<string, unknown>): Promise<TemplateSuratEntity> {
    return this.prisma.templateSurat.create({
      data: sanitizeTemplatePayload(data, true),
    });
  }

  async update(
    id: string,
    data: Record<string, unknown>,
  ): Promise<TemplateSuratEntity> {
    const updated = await this.prisma.templateSurat.update({
      where: { id },
      data: sanitizeTemplatePayload(data, false),
    });
    if (!updated) {
      throw new NotFoundException('Template surat tidak ditemukan.');
    }
    return updated;
  }

  async delete(id: string): Promise<TemplateSuratEntity> {
    const deleted = await this.prisma.templateSurat.delete({ where: { id } });
    if (!deleted) {
      throw new NotFoundException('Template surat tidak ditemukan.');
    }
    return deleted;
  }
}
