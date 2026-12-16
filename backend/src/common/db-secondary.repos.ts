import { ConflictException } from '@nestjs/common';
import postgres from 'postgres';
import {
  AuditLogEntity,
  NotifikasiEntity,
  PokjaEntity,
  asText,
  capSqlText,
} from './db-entities';
import { readJsonArrayFile, writeJsonArrayFile } from './json-file.store';

export interface DbContextAccessor {
  ensureInitialized: () => Promise<void>;
  getSql: () => postgres.Sql | null;
  backendRoot: string;
}

export function buildPokjaRepository(ctx: DbContextAccessor) {
  let cache = readJsonArrayFile<PokjaEntity>(
    ctx.backendRoot,
    'pokja_storage.json',
    [],
    true,
  );
  const reload = () => {
    cache = readJsonArrayFile<PokjaEntity>(
      ctx.backendRoot,
      'pokja_storage.json',
      [],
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
            target_user_id: string | null;
            target_nip: string | null;
            title: string;
            description: string;
            time_label: string;
            unread: boolean;
            category: string;
          }[]
        >`
          SELECT id, target_role, target_user_id, target_nip, title, description, time_label, unread, category
          FROM notifikasi
          WHERE id = ${args.where.id}
          LIMIT 1
        `;
        const r = rows[0];
        return r
          ? {
              id: r.id,
              targetRole: r.target_role,
              targetUserId: r.target_user_id ?? undefined,
              targetNip: r.target_nip ?? undefined,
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

    findMany: async (
      targetRole?: string,
      viewer?: { id?: string; nip?: string },
    ): Promise<NotifikasiEntity[]> => {
      await ctx.ensureInitialized();
      const roleFilter = targetRole?.trim().toUpperCase();
      const viewerId = viewer?.id?.trim();
      const viewerNip = viewer?.nip?.trim();
      const sql = ctx.getSql();
      if (sql) {
        type NotifRow = {
          id: string;
          target_role: string;
          target_user_id: string | null;
          target_nip: string | null;
          title: string;
          description: string;
          time_label: string;
          unread: boolean;
          category: string;
        };
        let rows: NotifRow[];
        if (roleFilter === 'USER') {
          if (!viewerId && !viewerNip) {
            rows = [];
          } else {
            rows = await sql<NotifRow[]>`
              SELECT id, target_role, target_user_id, target_nip, title, description, time_label, unread, category
              FROM notifikasi
              WHERE UPPER(target_role) = 'USER'
                AND (
                  (${viewerId || null}::text IS NOT NULL AND target_user_id = ${viewerId || null})
                  OR (${viewerNip || null}::text IS NOT NULL AND target_nip = ${viewerNip || null})
                )
              ORDER BY created_at DESC
            `;
          }
        } else if (roleFilter) {
          rows = await sql<NotifRow[]>`
            SELECT id, target_role, target_user_id, target_nip, title, description, time_label, unread, category
            FROM notifikasi
            WHERE UPPER(target_role) = ${roleFilter}
            ORDER BY created_at DESC
          `;
        } else {
          rows = await sql<NotifRow[]>`
            SELECT id, target_role, target_user_id, target_nip, title, description, time_label, unread, category
            FROM notifikasi
            ORDER BY created_at DESC
          `;
        }
        return rows.map((r) => ({
          id: r.id,
          targetRole: r.target_role,
          targetUserId: r.target_user_id ?? undefined,
          targetNip: r.target_nip ?? undefined,
          title: r.title,
          desc: r.description,
          time: r.time_label,
          unread: r.unread,
          category: r.category,
        }));
      }
      reload();
      if (roleFilter === 'USER') {
        if (!viewerId && !viewerNip) return [];
        return cache.filter(
          (n) =>
            n.targetRole.toUpperCase() === 'USER' &&
            ((viewerId && n.targetUserId === viewerId) ||
              (viewerNip && n.targetNip === viewerNip)),
        );
      }
      return roleFilter
        ? cache.filter((n) => n.targetRole.toUpperCase() === roleFilter)
        : [...cache];
    },

    create: async (args: {
      data: Partial<NotifikasiEntity>;
    }): Promise<NotifikasiEntity> => {
      await ctx.ensureInitialized();
      const created: NotifikasiEntity = {
        id: args.data.id?.trim() || `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        targetRole: (args.data.targetRole || 'USER').toUpperCase(),
        targetUserId: args.data.targetUserId?.trim() || undefined,
        targetNip: args.data.targetNip?.trim() || undefined,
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
            id, target_role, target_user_id, target_nip, title, description, time_label, unread, category
          ) VALUES (
            ${capSqlText(created.id, 40)},
            ${capSqlText(created.targetRole, 20, 'USER')},
            ${created.targetUserId ? capSqlText(created.targetUserId, 80) : null},
            ${created.targetNip ? capSqlText(created.targetNip, 40) : null},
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
            target_user_id: string | null;
            target_nip: string | null;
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
          RETURNING id, target_role, target_user_id, target_nip, title, description, time_label, unread, category
        `;
        const r = rows[0];
        return r
          ? {
              id: r.id,
              targetRole: r.target_role,
              targetUserId: r.target_user_id ?? undefined,
              targetNip: r.target_nip ?? undefined,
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

    markAllRead: async (
      targetRole?: string,
      viewer?: { id?: string; nip?: string },
    ): Promise<void> => {
      await ctx.ensureInitialized();
      const roleFilter = targetRole?.trim().toUpperCase();
      const viewerId = viewer?.id?.trim();
      const viewerNip = viewer?.nip?.trim();
      const sql = ctx.getSql();
      if (sql) {
        if (roleFilter === 'USER') {
          if (!viewerId && !viewerNip) return;
          await sql`
            UPDATE notifikasi SET unread = FALSE, updated_at = NOW()
            WHERE UPPER(target_role) = 'USER'
              AND (
                (${viewerId || null}::text IS NOT NULL AND target_user_id = ${viewerId || null})
                OR (${viewerNip || null}::text IS NOT NULL AND target_nip = ${viewerNip || null})
              )
          `;
        } else if (roleFilter) {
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
      cache = cache.map((n) => {
        if (roleFilter === 'USER') {
          const matchesUser =
            n.targetRole.toUpperCase() === 'USER' &&
            ((viewerId && n.targetUserId === viewerId) ||
              (viewerNip && n.targetNip === viewerNip));
          return matchesUser ? { ...n, unread: false } : n;
        }
        return !roleFilter || n.targetRole.toUpperCase() === roleFilter
          ? { ...n, unread: false }
          : n;
      });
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

    clearAll: async (
      targetRole?: string,
      viewer?: { id?: string; nip?: string },
    ): Promise<void> => {
      await ctx.ensureInitialized();
      const roleFilter = targetRole?.trim().toUpperCase();
      const viewerId = viewer?.id?.trim();
      const viewerNip = viewer?.nip?.trim();
      const sql = ctx.getSql();
      if (sql) {
        if (roleFilter === 'USER') {
          if (!viewerId && !viewerNip) return;
          await sql`
            DELETE FROM notifikasi
            WHERE UPPER(target_role) = 'USER'
              AND (
                (${viewerId || null}::text IS NOT NULL AND target_user_id = ${viewerId || null})
                OR (${viewerNip || null}::text IS NOT NULL AND target_nip = ${viewerNip || null})
              )
          `;
        } else if (roleFilter) {
          await sql`
            DELETE FROM notifikasi WHERE UPPER(target_role) = ${roleFilter}
          `;
        } else {
          await sql`DELETE FROM notifikasi`;
        }
        return;
      }
      reload();
      if (roleFilter === 'USER') {
        if (!viewerId && !viewerNip) return;
        cache = cache.filter(
          (n) =>
            !(
              n.targetRole.toUpperCase() === 'USER' &&
              ((viewerId && n.targetUserId === viewerId) ||
                (viewerNip && n.targetNip === viewerNip))
            ),
        );
      } else {
        cache = roleFilter
          ? cache.filter((n) => n.targetRole.toUpperCase() !== roleFilter)
          : [];
      }
      save();
    },
  };
}

export function buildAuditLogRepository(ctx: DbContextAccessor) {
  let cache: AuditLogEntity[] = [];
  let writesSincePrune = 0;
  const AUDIT_RETENTION_DAYS = 90;
  const reload = () => {
    cache = readJsonArrayFile<AuditLogEntity>(
      ctx.backendRoot,
      'audit_log_storage.json',
    );
  };
  const save = () => {
    writeJsonArrayFile(
      ctx.backendRoot,
      'audit_log_storage.json',
      cache.slice(0, 500),
    );
  };
  const pruneOldEntries = async () => {
    const cutoff = Date.now() - AUDIT_RETENTION_DAYS * 24 * 60 * 60 * 1000;
    const sql = ctx.getSql();
    if (sql) {
      await sql`
        DELETE FROM audit_log
        WHERE created_at < NOW() - INTERVAL '90 days'
      `;
      return;
    }
    reload();
    cache = cache.filter((entry) => {
      const createdAt = entry.createdAt ? Date.parse(entry.createdAt) : NaN;
      return !Number.isFinite(createdAt) || createdAt >= cutoff;
    });
    save();
  };

  return {
    record: async (entry: Omit<AuditLogEntity, 'id' | 'createdAt'>): Promise<void> => {
      try {
        await ctx.ensureInitialized();
        const item: AuditLogEntity = {
          id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          actorId: entry.actorId?.slice(0, 40),
          actorNama: entry.actorNama?.slice(0, 120),
          actorRole: entry.actorRole?.slice(0, 20),
          action: capSqlText(entry.action, 50, 'UNKNOWN'),
          targetType: entry.targetType?.slice(0, 40),
          targetId: entry.targetId?.slice(0, 60),
          detail:
            typeof entry.detail === 'string'
              ? entry.detail.slice(0, 1000)
              : undefined,
          ipAddress: entry.ipAddress?.slice(0, 80),
          createdAt: new Date().toISOString(),
        };

        const sql = ctx.getSql();
        if (sql) {
          await sql`
            INSERT INTO audit_log (
              id, actor_id, actor_nama, actor_role, action,
              target_type, target_id, detail, ip_address
            ) VALUES (
              ${item.id},
              ${item.actorId ?? null},
              ${item.actorNama ?? null},
              ${item.actorRole ?? null},
              ${item.action},
              ${item.targetType ?? null},
              ${item.targetId ?? null},
              ${item.detail ?? null},
              ${item.ipAddress ?? null}
            )
          `;
          writesSincePrune += 1;
          if (writesSincePrune >= 100) {
            writesSincePrune = 0;
            await pruneOldEntries();
          }
          return;
        }
        reload();
        cache.unshift(item);
        save();
        writesSincePrune += 1;
        if (writesSincePrune >= 100) {
          writesSincePrune = 0;
          await pruneOldEntries();
        }
      } catch {
        // Non-blocking audit logging
      }
    },

    findMany: async (limit = 100): Promise<AuditLogEntity[]> => {
      await ctx.ensureInitialized();
      const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 500);
      const sql = ctx.getSql();
      if (sql) {
        const rows = await sql<{
          id: string;
          actor_id: string | null;
          actor_nama: string | null;
          actor_role: string | null;
          action: string;
          target_type: string | null;
          target_id: string | null;
          detail: string | null;
          ip_address: string | null;
          created_at: Date;
        }[]>`
          SELECT id, actor_id, actor_nama, actor_role, action,
                 target_type, target_id, detail, ip_address, created_at
          FROM audit_log
          ORDER BY created_at DESC
          LIMIT ${safeLimit}
        `;
        return rows.map((r) => ({
          id: r.id,
          actorId: r.actor_id ?? undefined,
          actorNama: r.actor_nama ?? undefined,
          actorRole: r.actor_role ?? undefined,
          action: r.action,
          targetType: r.target_type ?? undefined,
          targetId: r.target_id ?? undefined,
          detail: r.detail ?? undefined,
          ipAddress: r.ip_address ?? undefined,
          createdAt: r.created_at?.toISOString?.() || undefined,
        }));
      }
      reload();
      return cache.slice(0, safeLimit);
    },
  };
}
