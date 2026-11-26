import postgres from 'postgres';
import {
  TemplateSuratEntity,
  asText,
  capSqlText,
  parseJsonPayload,
} from './db-entities';
import { createJsonbPayloadBaseOps } from './db-jsonb.helper';
import { DbContextAccessor } from './db-secondary.repos';
import { readJsonArrayFile, writeJsonArrayFile } from './json-file.store';

export function buildTemplateSuratRepository(ctx: DbContextAccessor) {
  let cache = readJsonArrayFile<TemplateSuratEntity>(
    ctx.backendRoot,
    'templates_storage.json',
  );
  const reload = () => {
    cache = readJsonArrayFile<TemplateSuratEntity>(
      ctx.backendRoot,
      'templates_storage.json',
    );
  };
  const save = () => {
    writeJsonArrayFile(ctx.backendRoot, 'templates_storage.json', cache);
  };

  const baseOps = createJsonbPayloadBaseOps<TemplateSuratEntity>(ctx, {
    tableName: 'template_surat',
    getList: () => cache,
    reload,
    save,
  });

  return {
    ...baseOps,

    create: async (args: {
      data: Record<string, unknown>;
    }): Promise<TemplateSuratEntity> => {
      await ctx.ensureInitialized();
      const nowIso = new Date().toISOString();
      const newTemplate: TemplateSuratEntity = {
        ...(args.data as Partial<TemplateSuratEntity>),
        id:
          typeof args.data.id === 'string' && args.data.id.trim()
            ? args.data.id.trim()
            : `TPL-${Date.now()}`,
        namaTemplate: asText(args.data.namaTemplate, 'Template Surat'),
        kategoriTemplate: asText(args.data.kategoriTemplate, 'INDIVIDU'),
        kontenHtml: asText(args.data.kontenHtml),
        sertakanKopResmi: Boolean(args.data.sertakanKopResmi),
        dibuatOleh: asText(args.data.dibuatOleh, 'Pejabat Approval'),
        diperbaruiPada: asText(args.data.diperbaruiPada, nowIso),
        aktif: args.data.aktif !== undefined ? Boolean(args.data.aktif) : true,
        createdAt:
          typeof args.data.createdAt === 'string'
            ? args.data.createdAt
            : nowIso,
        updatedAt: nowIso,
      };

      const sql = ctx.getSql();
      if (sql) {
        const rows = await sql<{ payload: unknown }[]>`
          INSERT INTO template_surat (
            id, nama_template, kategori_template, aktif, payload
          ) VALUES (
            ${capSqlText(newTemplate.id, 40)},
            ${capSqlText(newTemplate.namaTemplate, 150, 'Template Surat')},
            ${capSqlText(newTemplate.kategoriTemplate, 30, 'INDIVIDU')},
            ${newTemplate.aktif},
            ${sql.json(newTemplate as postgres.JSONValue)}
          )
          ON CONFLICT (id) DO UPDATE SET
            nama_template = EXCLUDED.nama_template,
            kategori_template = EXCLUDED.kategori_template,
            aktif = EXCLUDED.aktif,
            payload = EXCLUDED.payload,
            updated_at = NOW()
          RETURNING payload
        `;
        return parseJsonPayload<TemplateSuratEntity>(rows[0].payload);
      }

      reload();
      const existingIdx = cache.findIndex((tpl) => tpl.id === newTemplate.id);
      if (existingIdx !== -1) {
        cache[existingIdx] = newTemplate;
      } else {
        cache.unshift(newTemplate);
      }
      save();
      return newTemplate;
    },

    update: async (args: {
      where: { id: string };
      data: Record<string, unknown>;
    }): Promise<TemplateSuratEntity | null> => {
      await ctx.ensureInitialized();
      const sql = ctx.getSql();
      if (sql) {
        const existing = await baseOps.findUnique({
          where: { id: args.where.id },
        });
        if (!existing) return null;

        const updatedTemplate: TemplateSuratEntity = {
          ...existing,
          ...(args.data as Partial<TemplateSuratEntity>),
          id: existing.id,
          updatedAt: new Date().toISOString(),
        };

        const rows = await sql<{ payload: unknown }[]>`
          UPDATE template_surat
          SET
            nama_template = ${capSqlText(updatedTemplate.namaTemplate, 150, 'Template Surat')},
            kategori_template = ${capSqlText(updatedTemplate.kategoriTemplate, 30, 'INDIVIDU')},
            aktif = ${Boolean(updatedTemplate.aktif)},
            payload = ${sql.json(updatedTemplate as postgres.JSONValue)},
            updated_at = NOW()
          WHERE id = ${args.where.id}
          RETURNING payload
        `;
        return rows[0]
          ? parseJsonPayload<TemplateSuratEntity>(rows[0].payload)
          : null;
      }

      reload();
      const index = cache.findIndex((tpl) => tpl.id === args.where.id);
      if (index !== -1) {
        cache[index] = {
          ...cache[index],
          ...(args.data as Partial<TemplateSuratEntity>),
          id: cache[index].id,
          updatedAt: new Date().toISOString(),
        };
        save();
        return cache[index];
      }
      return null;
    },
  };
}
