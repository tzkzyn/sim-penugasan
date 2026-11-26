import postgres from 'postgres';
import {
  SuratTugasEntity,
  asText,
  capSqlText,
  parseJsonPayload,
} from './db-entities';
import { createJsonbPayloadBaseOps } from './db-jsonb.helper';
import { DbContextAccessor } from './db-secondary.repos';

export function buildSuratTugasRepository(
  ctx: DbContextAccessor,
  getInMemoryTasks: () => SuratTugasEntity[],
  reloadTaskStorage: () => void,
  saveTaskStorage: () => void,
) {
  const baseOps = createJsonbPayloadBaseOps<SuratTugasEntity>(ctx, {
    tableName: 'surat_tugas',
    getList: getInMemoryTasks,
    reload: reloadTaskStorage,
    save: saveTaskStorage,
  });

  return {
    ...baseOps,

    create: async (args: {
      data: Record<string, unknown>;
    }): Promise<SuratTugasEntity> => {
      await ctx.ensureInitialized();
      const newTask: SuratTugasEntity = {
        ...(args.data as Partial<SuratTugasEntity>),
        id:
          typeof args.data.id === 'string' && args.data.id.trim()
            ? args.data.id.trim()
            : `st-${Date.now()}`,
        nomorSurat: asText(args.data.nomorSurat),
        perihal: asText(args.data.perihal, 'Penugasan Baru'),
        unitKerja: asText(args.data.unitKerja, 'RBI'),
        tanggalMulai: asText(args.data.tanggalMulai),
        tanggalSelesai: asText(args.data.tanggalSelesai),
        lokasiPenugasan: asText(args.data.lokasiPenugasan),
        status: asText(args.data.status, 'DRAFT'),
        createdAt:
          typeof args.data.createdAt === 'string'
            ? args.data.createdAt
            : new Date().toISOString(),
      };

      const sql = ctx.getSql();
      if (sql) {
        const rows = await sql<{ payload: unknown }[]>`
          INSERT INTO surat_tugas (
            id, nomor_surat, perihal, unit_kerja, tanggal_mulai,
            tanggal_selesai, lokasi_penugasan, status, payload
          ) VALUES (
            ${capSqlText(newTask.id, 40)},
            ${capSqlText(newTask.nomorSurat, 80)},
            ${capSqlText(newTask.perihal, 200, 'Penugasan Baru')},
            ${capSqlText(newTask.unitKerja, 20, 'RBI')},
            ${capSqlText(newTask.tanggalMulai, 15)},
            ${capSqlText(newTask.tanggalSelesai, 15)},
            ${capSqlText(newTask.lokasiPenugasan, 200)},
            ${capSqlText(newTask.status, 30, 'DRAFT')},
            ${sql.json(newTask as postgres.JSONValue)}
          )
          RETURNING payload
        `;
        return parseJsonPayload<SuratTugasEntity>(rows[0].payload);
      }

      reloadTaskStorage();
      getInMemoryTasks().unshift(newTask);
      saveTaskStorage();
      return newTask;
    },

    update: async (args: {
      where: { id: string };
      data: Record<string, unknown>;
    }): Promise<SuratTugasEntity | null> => {
      await ctx.ensureInitialized();
      const sql = ctx.getSql();
      if (sql) {
        const existing = await baseOps.findUnique({
          where: { id: args.where.id },
        });
        if (!existing) return null;

        const updatedTask: SuratTugasEntity = {
          ...existing,
          ...(args.data as Partial<SuratTugasEntity>),
          id: existing.id,
          updatedAt: new Date().toISOString(),
        };

        const rows = await sql<{ payload: unknown }[]>`
          UPDATE surat_tugas
          SET
            nomor_surat = ${capSqlText(updatedTask.nomorSurat, 80)},
            perihal = ${capSqlText(updatedTask.perihal, 200)},
            unit_kerja = ${capSqlText(updatedTask.unitKerja, 20, 'RBI')},
            tanggal_mulai = ${capSqlText(updatedTask.tanggalMulai, 15)},
            tanggal_selesai = ${capSqlText(updatedTask.tanggalSelesai, 15)},
            lokasi_penugasan = ${capSqlText(updatedTask.lokasiPenugasan, 200)},
            status = ${capSqlText(updatedTask.status, 30, 'DRAFT')},
            payload = ${sql.json(updatedTask as postgres.JSONValue)},
            updated_at = NOW()
          WHERE id = ${args.where.id}
          RETURNING payload
        `;
        return rows[0]
          ? parseJsonPayload<SuratTugasEntity>(rows[0].payload)
          : null;
      }

      reloadTaskStorage();
      const list = getInMemoryTasks();
      const index = list.findIndex((t) => t.id === args.where.id);
      if (index !== -1) {
        list[index] = {
          ...list[index],
          ...(args.data as Partial<SuratTugasEntity>),
          id: list[index].id,
          updatedAt: new Date().toISOString(),
        };
        saveTaskStorage();
        return list[index];
      }
      return null;
    },
  };
}
