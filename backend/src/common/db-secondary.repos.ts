import { ConflictException } from '@nestjs/common';
import postgres from 'postgres';
import {
  DEFAULT_POKJA_SEED,
  NotifikasiEntity,
  PengajuanCutiEntity,
  PokjaEntity,
  asText,
  capSqlText,
  normalizeUnitKerja,
  parseJsonPayload,
} from './db-entities';
import { createJsonbPayloadBaseOps } from './db-jsonb.helper';
import { readJsonArrayFile, writeJsonArrayFile } from './json-file.store';

export interface DbContextAccessor {
  ensureInitialized: () => Promise<void>;
  getSql: () => postgres.Sql | null;
  backendRoot: string;
}

export function buildCutiRepository(ctx: DbContextAccessor) {
  let cache = readJsonArrayFile<PengajuanCutiEntity>(
    ctx.backendRoot,
    'cuti_storage.json',
  );
  const reload = () => {
    cache = readJsonArrayFile<PengajuanCutiEntity>(
      ctx.backendRoot,
      'cuti_storage.json',
    );
  };
  const save = () => {
    writeJsonArrayFile(ctx.backendRoot, 'cuti_storage.json', cache);
  };

  const baseOps = createJsonbPayloadBaseOps<PengajuanCutiEntity>(ctx, {
    tableName: 'pengajuan_cuti',
    getList: () => cache,
    reload,
    save,
  });

  return {
    ...baseOps,

    create: async (args: {
      data: Record<string, unknown>;
    }): Promise<PengajuanCutiEntity> => {
      await ctx.ensureInitialized();
      const nowIso = new Date().toISOString();
      const jenisRaw = asText(args.data.jenis, 'CUTI').toUpperCase();
      const jenis: PengajuanCutiEntity['jenis'] =
        jenisRaw === 'IZIN' || jenisRaw === 'SAKIT' || jenisRaw === 'DINAS_LUAR'
          ? jenisRaw
          : 'CUTI';
      const statusRaw = asText(args.data.status, 'MENUNGGU').toUpperCase();
      const status: PengajuanCutiEntity['status'] =
        statusRaw === 'DISETUJUI' || statusRaw === 'DITOLAK'
          ? statusRaw
          : 'MENUNGGU';

      const newCuti: PengajuanCutiEntity = {
        ...(args.data as Partial<PengajuanCutiEntity>),
        id:
          typeof args.data.id === 'string' && args.data.id.trim()
            ? args.data.id.trim()
            : `cuti-${Date.now()}`,
        nama: asText(args.data.nama, 'Pegawai'),
        nip: asText(args.data.nip),
        unitKerja: normalizeUnitKerja(args.data.unitKerja),
        jenis,
        mulai: asText(args.data.mulai),
        selesai: asText(args.data.selesai),
        alasan: asText(args.data.alasan),
        status,
        tanggalPengajuan: asText(
          args.data.tanggalPengajuan,
          nowIso.slice(0, 10),
        ),
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const sql = ctx.getSql();
      if (sql) {
        const rows = await sql<{ payload: unknown }[]>`
          INSERT INTO pengajuan_cuti (
            id, nip, nama, unit_kerja, jenis, mulai, selesai, status, payload
          ) VALUES (
            ${capSqlText(newCuti.id, 40)},
            ${capSqlText(newCuti.nip, 25)},
            ${capSqlText(newCuti.nama, 120, 'Pegawai')},
            ${capSqlText(newCuti.unitKerja, 20, 'RBI')},
            ${capSqlText(newCuti.jenis, 20, 'CUTI')},
            ${capSqlText(newCuti.mulai, 15)},
            ${capSqlText(newCuti.selesai, 15)},
            ${capSqlText(newCuti.status, 20, 'MENUNGGU')},
            ${sql.json(newCuti as postgres.JSONValue)}
          )
          RETURNING payload
        `;
        return parseJsonPayload<PengajuanCutiEntity>(rows[0].payload);
      }

      reload();
      cache.unshift(newCuti);
      save();
      return newCuti;
    },

    update: async (args: {
      where: { id: string };
      data: Record<string, unknown>;
    }): Promise<PengajuanCutiEntity | null> => {
      await ctx.ensureInitialized();
      const sql = ctx.getSql();
      if (sql) {
        const existing = await baseOps.findUnique({
          where: { id: args.where.id },
        });
        if (!existing) return null;

        const updatedCuti: PengajuanCutiEntity = {
          ...existing,
          ...(args.data as Partial<PengajuanCutiEntity>),
          id: existing.id,
          updatedAt: new Date().toISOString(),
        };

        const rows = await sql<{ payload: unknown }[]>`
          UPDATE pengajuan_cuti
          SET
            status = ${capSqlText(updatedCuti.status, 20, 'MENUNGGU')},
            payload = ${sql.json(updatedCuti as postgres.JSONValue)},
            updated_at = NOW()
          WHERE id = ${args.where.id}
          RETURNING payload
        `;
        return rows[0]
          ? parseJsonPayload<PengajuanCutiEntity>(rows[0].payload)
          : null;
      }

      reload();
      const index = cache.findIndex((item) => item.id === args.where.id);
      if (index !== -1) {
        cache[index] = {
          ...cache[index],
          ...(args.data as Partial<PengajuanCutiEntity>),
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

export function buildPokjaRepository(ctx: DbContextAccessor) {
  let cache = readJsonArrayFile<PokjaEntity>(
    ctx.backendRoot,
    'pokja_storage.json',
    DEFAULT_POKJA_SEED,
    true,
  );
  const reload = () => {
    cache = readJsonArrayFile<PokjaEntity>(
      ctx.backendRoot,
      'pokja_storage.json',
      DEFAULT_POKJA_SEED,
      true,
    );
  };
  const save = () => {
    writeJsonArrayFile(ctx.backendRoot, 'pokja_storage.json', cache);
  };

  return {
    findMany: async (): Promise<PokjaEntity[]> => {
      await ctx.ensureInitialized();
      const sql = ctx.getSql();
      if (sql) {
        const rows = await sql<
          {
            id: string;
            kode: string;
            nama: string;
            created_at: Date;
            updated_at: Date;
          }[]
        >`
          SELECT id, kode, nama, created_at, updated_at FROM pokja ORDER BY kode ASC
        `;
        return rows.map((r) => ({
          id: r.id,
          kode: r.kode,
          nama: r.nama,
          createdAt: r.created_at?.toISOString(),
          updatedAt: r.updated_at?.toISOString(),
        }));
      }
      reload();
      return [...cache];
    },

    create: async (args: {
      data: { id?: string; kode: string; nama: string };
    }): Promise<PokjaEntity> => {
      await ctx.ensureInitialized();
      const kode = args.data.kode.trim().toUpperCase();
      const nama = args.data.nama.trim();
      const id = args.data.id?.trim() || `pokja-${Date.now()}`;
      const nowIso = new Date().toISOString();

      const sql = ctx.getSql();
      if (sql) {
        const existing = await sql<{ id: string }[]>`
          SELECT id FROM pokja WHERE UPPER(kode) = ${kode} LIMIT 1
        `;
        if (existing.length > 0) {
          throw new ConflictException(`Kode POKJA "${kode}" sudah digunakan.`);
        }
        await sql`
          INSERT INTO pokja (id, kode, nama)
          VALUES (${capSqlText(id, 40)}, ${capSqlText(kode, 20)}, ${capSqlText(nama, 120)})
        `;
        return { id, kode, nama, createdAt: nowIso, updatedAt: nowIso };
      }

      reload();
      if (cache.some((p) => p.kode.toUpperCase() === kode)) {
        throw new ConflictException(`Kode POKJA "${kode}" sudah digunakan.`);
      }
      const created: PokjaEntity = {
        id,
        kode,
        nama,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      cache.push(created);
      save();
      return created;
    },

    update: async (args: {
      where: { id: string };
      data: { kode?: string; nama?: string };
    }): Promise<PokjaEntity | null> => {
      await ctx.ensureInitialized();
      const kode = args.data.kode?.trim().toUpperCase();
      const nama = args.data.nama?.trim();
      const nowIso = new Date().toISOString();

      const sql = ctx.getSql();
      if (sql) {
        const currentRows = await sql<
          { id: string; kode: string; nama: string }[]
        >`
          SELECT id, kode, nama FROM pokja WHERE id = ${args.where.id} LIMIT 1
        `;
        if (!currentRows[0]) return null;
        const nextKode = kode || currentRows[0].kode;
        const nextNama = nama || currentRows[0].nama;

        const dup = await sql<{ id: string }[]>`
          SELECT id FROM pokja WHERE UPPER(kode) = ${nextKode} AND id <> ${args.where.id} LIMIT 1
        `;
        if (dup.length > 0) {
          throw new ConflictException(
            `Kode POKJA "${nextKode}" sudah digunakan.`,
          );
        }

        await sql`
          UPDATE pokja SET kode = ${capSqlText(nextKode, 20)}, nama = ${capSqlText(nextNama, 120)}, updated_at = NOW()
          WHERE id = ${args.where.id}
        `;
        return {
          id: args.where.id,
          kode: nextKode,
          nama: nextNama,
          updatedAt: nowIso,
        };
      }

      reload();
      const idx = cache.findIndex((p) => p.id === args.where.id);
      if (idx === -1) return null;
      const nextKode = kode || cache[idx].kode;
      const nextNama = nama || cache[idx].nama;
      if (
        cache.some(
          (p) => p.kode.toUpperCase() === nextKode && p.id !== args.where.id,
        )
      ) {
        throw new ConflictException(
          `Kode POKJA "${nextKode}" sudah digunakan.`,
        );
      }
      cache[idx] = {
        ...cache[idx],
        kode: nextKode,
        nama: nextNama,
        updatedAt: nowIso,
      };
      save();
      return cache[idx];
    },

    delete: async (args: {
      where: { id: string };
    }): Promise<PokjaEntity | null> => {
      await ctx.ensureInitialized();
      const sql = ctx.getSql();
      if (sql) {
        const rows = await sql<{ id: string; kode: string; nama: string }[]>`
          DELETE FROM pokja WHERE id = ${args.where.id} RETURNING id, kode, nama
        `;
        return rows[0]
          ? { id: rows[0].id, kode: rows[0].kode, nama: rows[0].nama }
          : null;
      }
      reload();
      const idx = cache.findIndex((p) => p.id === args.where.id);
      if (idx === -1) return null;
      const removed = cache.splice(idx, 1)[0];
      save();
      return removed;
    },
  };
}

export function buildNotifikasiRepository(ctx: DbContextAccessor) {
  let cache = readJsonArrayFile<NotifikasiEntity>(
    ctx.backendRoot,
    'notifikasi_storage.json',
  );
  const reload = () => {
    cache = readJsonArrayFile<NotifikasiEntity>(
      ctx.backendRoot,
      'notifikasi_storage.json',
    );
  };
  const save = () => {
    writeJsonArrayFile(ctx.backendRoot, 'notifikasi_storage.json', cache);
  };

  return {
    findUnique: async (args: {
      where: { id: string };
    }): Promise<NotifikasiEntity | null> => {
      await ctx.ensureInitialized();
      const sql = ctx.getSql();
      if (sql) {
        const rows = await sql<
          {
            id: string;
            target_role: string;
            title: string;
            description: string;
            time_label: string;
            unread: boolean;
            category: string;
          }[]
        >`
          SELECT id, target_role, title, description, time_label, unread, category
          FROM notifikasi
          WHERE id = ${args.where.id}
          LIMIT 1
        `;
        const r = rows[0];
        return r
          ? {
              id: r.id,
              targetRole: r.target_role,
              title: r.title,
              desc: r.description,
              time: r.time_label,
              unread: r.unread,
              category: r.category,
            }
          : null;
      }
      reload();
      return cache.find((n) => n.id === args.where.id) ?? null;
    },

    findMany: async (targetRole?: string): Promise<NotifikasiEntity[]> => {
      await ctx.ensureInitialized();
      const roleFilter = targetRole?.trim().toUpperCase();
      const sql = ctx.getSql();
      if (sql) {
        const rows = roleFilter
          ? await sql<
              {
                id: string;
                target_role: string;
                title: string;
                description: string;
                time_label: string;
                unread: boolean;
                category: string;
              }[]
            >`
              SELECT id, target_role, title, description, time_label, unread, category
              FROM notifikasi
              WHERE UPPER(target_role) = ${roleFilter}
              ORDER BY created_at DESC
            `
          : await sql<
              {
                id: string;
                target_role: string;
                title: string;
                description: string;
                time_label: string;
                unread: boolean;
                category: string;
              }[]
            >`
              SELECT id, target_role, title, description, time_label, unread, category
              FROM notifikasi
              ORDER BY created_at DESC
            `;
        return rows.map((r) => ({
          id: r.id,
          targetRole: r.target_role,
          title: r.title,
          desc: r.description,
          time: r.time_label,
          unread: r.unread,
          category: r.category,
        }));
      }
      reload();
      return roleFilter
        ? cache.filter((n) => n.targetRole.toUpperCase() === roleFilter)
        : [...cache];
    },

    create: async (args: {
      data: Partial<NotifikasiEntity>;
    }): Promise<NotifikasiEntity> => {
      await ctx.ensureInitialized();
      const created: NotifikasiEntity = {
        id: args.data.id?.trim() || `notif-${Date.now()}`,
        targetRole: (args.data.targetRole || 'USER').toUpperCase(),
        title: asText(args.data.title, 'Notifikasi'),
        desc: asText(args.data.desc),
        time: asText(args.data.time, 'Baru saja'),
        unread:
          args.data.unread !== undefined ? Boolean(args.data.unread) : true,
        category: asText(args.data.category, 'SISTEM'),
      };

      const sql = ctx.getSql();
      if (sql) {
        await sql`
          INSERT INTO notifikasi (
            id, target_role, title, description, time_label, unread, category
          ) VALUES (
            ${capSqlText(created.id, 40)},
            ${capSqlText(created.targetRole, 20, 'USER')},
            ${capSqlText(created.title, 150, 'Notifikasi')},
            ${created.desc},
            ${capSqlText(created.time, 40, 'Baru saja')},
            ${created.unread},
            ${capSqlText(created.category, 20, 'SISTEM')}
          )
        `;
        return created;
      }

      reload();
      cache.unshift(created);
      save();
      return created;
    },

    update: async (args: {
      where: { id: string };
      data: { unread?: boolean };
    }): Promise<NotifikasiEntity | null> => {
      await ctx.ensureInitialized();
      const sql = ctx.getSql();
      if (sql) {
        const rows = await sql<
          {
            id: string;
            target_role: string;
            title: string;
            description: string;
            time_label: string;
            unread: boolean;
            category: string;
          }[]
        >`
          UPDATE notifikasi
          SET unread = ${Boolean(args.data.unread)}, updated_at = NOW()
          WHERE id = ${args.where.id}
          RETURNING id, target_role, title, description, time_label, unread, category
        `;
        const r = rows[0];
        return r
          ? {
              id: r.id,
              targetRole: r.target_role,
              title: r.title,
              desc: r.description,
              time: r.time_label,
              unread: r.unread,
              category: r.category,
            }
          : null;
      }

      reload();
      const idx = cache.findIndex((n) => n.id === args.where.id);
      if (idx === -1) return null;
      cache[idx] = {
        ...cache[idx],
        unread: Boolean(args.data.unread),
      };
      save();
      return cache[idx];
    },

    markAllRead: async (targetRole?: string): Promise<void> => {
      await ctx.ensureInitialized();
      const roleFilter = targetRole?.trim().toUpperCase();
      const sql = ctx.getSql();
      if (sql) {
        if (roleFilter) {
          await sql`
            UPDATE notifikasi SET unread = FALSE, updated_at = NOW()
            WHERE UPPER(target_role) = ${roleFilter}
          `;
        } else {
          await sql`UPDATE notifikasi SET unread = FALSE, updated_at = NOW()`;
        }
        return;
      }
      reload();
      cache = cache.map((n) =>
        !roleFilter || n.targetRole.toUpperCase() === roleFilter
          ? { ...n, unread: false }
          : n,
      );
      save();
    },

    delete: async (args: { where: { id: string } }): Promise<boolean> => {
      await ctx.ensureInitialized();
      const sql = ctx.getSql();
      if (sql) {
        const rows = await sql<{ id: string }[]>`
          DELETE FROM notifikasi WHERE id = ${args.where.id} RETURNING id
        `;
        return rows.length > 0;
      }
      reload();
      const before = cache.length;
      cache = cache.filter((n) => n.id !== args.where.id);
      save();
      return cache.length < before;
    },

    clearAll: async (targetRole?: string): Promise<void> => {
      await ctx.ensureInitialized();
      const roleFilter = targetRole?.trim().toUpperCase();
      const sql = ctx.getSql();
      if (sql) {
        if (roleFilter) {
          await sql`
            DELETE FROM notifikasi WHERE UPPER(target_role) = ${roleFilter}
          `;
        } else {
          await sql`DELETE FROM notifikasi`;
        }
        return;
      }
      reload();
      cache = roleFilter
        ? cache.filter((n) => n.targetRole.toUpperCase() !== roleFilter)
        : [];
      save();
    },
  };
}
