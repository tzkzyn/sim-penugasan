import { parseJsonPayload } from './db-entities';
import { DbContextAccessor } from './db-secondary.repos';

interface JsonbTableStorageBridge<T extends { id: string }> {
  tableName: 'surat_tugas' | 'template_surat' | 'pengajuan_cuti';
  getList: () => T[];
  reload: () => void;
  save: () => void;
}

/**
 * Shared DRY helper for PostgreSQL tables that store entity payloads in a `payload JSONB` column
 * with local JSON file fallback.
 */
export function createJsonbPayloadBaseOps<T extends { id: string }>(
  ctx: DbContextAccessor,
  bridge: JsonbTableStorageBridge<T>,
) {
  const findMany = async (): Promise<T[]> => {
    await ctx.ensureInitialized();
    const sql = ctx.getSql();
    if (sql) {
      const rows =
        bridge.tableName === 'template_surat'
          ? await sql<{ payload: unknown }[]>`
              SELECT payload FROM ${sql(bridge.tableName)}
              ORDER BY updated_at DESC, created_at DESC
            `
          : await sql<{ payload: unknown }[]>`
              SELECT payload FROM ${sql(bridge.tableName)}
              ORDER BY created_at DESC
            `;
      return rows.map((row) => parseJsonPayload<T>(row.payload));
    }
    bridge.reload();
    return [...bridge.getList()];
  };

  const findUnique = async (args: {
    where: { id: string };
  }): Promise<T | null> => {
    await ctx.ensureInitialized();
    const sql = ctx.getSql();
    if (sql) {
      const rows = await sql<{ payload: unknown }[]>`
        SELECT payload FROM ${sql(bridge.tableName)}
        WHERE id = ${args.where.id}
        LIMIT 1
      `;
      return rows[0] ? parseJsonPayload<T>(rows[0].payload) : null;
    }
    bridge.reload();
    return bridge.getList().find((item) => item.id === args.where.id) || null;
  };

  const deleteById = async (args: {
    where: { id: string };
  }): Promise<T | null> => {
    await ctx.ensureInitialized();
    const sql = ctx.getSql();
    if (sql) {
      const rows = await sql<{ payload: unknown }[]>`
        DELETE FROM ${sql(bridge.tableName)}
        WHERE id = ${args.where.id}
        RETURNING payload
      `;
      return rows[0] ? parseJsonPayload<T>(rows[0].payload) : null;
    }
    bridge.reload();
    const list = bridge.getList();
    const index = list.findIndex((item) => item.id === args.where.id);
    if (index !== -1) {
      const removed = list.splice(index, 1)[0];
      bridge.save();
      return removed;
    }
    return null;
  };

  return {
    findMany,
    findUnique,
    delete: deleteById,
  };
}
