import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { hashPassword, verifyPassword } from '../modules/auth/crypto.util';
import {
  PegawaiDbRow,
  PegawaiEntity,
  deriveUsername,
  isSafeAvatarUrl,
  mapRowToPegawai,
  normalizeRole,
  normalizeUnitKerja,
  sanitizePegawai,
} from './db-entities';
import { DbContextAccessor } from './db-secondary.repos';

export function buildPegawaiRepository(
  ctx: DbContextAccessor,
  getInMemoryPegawai: () => PegawaiEntity[],
  reloadPegawaiStorage: () => void,
  savePegawaiStorage: () => void,
) {
  const findUnique = async (args: {
    where: { id: string };
  }): Promise<PegawaiEntity | null> => {
    await ctx.ensureInitialized();
    const sql = ctx.getSql();
    if (sql) {
      const rows = await sql<PegawaiDbRow[]>`
        SELECT
          id, nama, nip, unit_kerja, jabatan, pangkat_golongan,
          telepon, email, foto_avatar, username, password, role
        FROM pegawai
        WHERE id = ${args.where.id}
        LIMIT 1
      `;
      return rows[0] ? mapRowToPegawai(rows[0]) : null;
    }
    reloadPegawaiStorage();
    const found = getInMemoryPegawai().find((p) => p.id === args.where.id);
    return found ? sanitizePegawai(found) : null;
  };

  const countSuperAdmins = async (): Promise<number> => {
    const sql = ctx.getSql();
    if (sql) {
      const [{ total }] = await sql<[{ total: number }]>`
        SELECT COUNT(*)::int AS total FROM pegawai WHERE UPPER(role) = 'SUPER_ADMIN'
      `;
      return total;
    }
    reloadPegawaiStorage();
    return getInMemoryPegawai().filter((p) => p.role === 'SUPER_ADMIN').length;
  };

  return {
    findMany: async (): Promise<PegawaiEntity[]> => {
      await ctx.ensureInitialized();
      const sql = ctx.getSql();
      if (sql) {
        const rows = await sql<PegawaiDbRow[]>`
          SELECT
            id, nama, nip, unit_kerja, jabatan, pangkat_golongan,
            telepon, email, foto_avatar, username, password, role
          FROM pegawai
          ORDER BY created_at ASC, id ASC
        `;
        return rows.map(mapRowToPegawai);
      }
      reloadPegawaiStorage();
      return getInMemoryPegawai().map(sanitizePegawai);
    },

    findUnique,

    verifyCredentials: async (
      identifier: string,
      plainPassword: string,
    ): Promise<PegawaiEntity | null> => {
      await ctx.ensureInitialized();
      const cleanId = identifier.trim().toLowerCase();
      if (!cleanId || !plainPassword) return null;

      const sql = ctx.getSql();
      if (sql) {
        const rows = await sql<PegawaiDbRow[]>`
          SELECT
            id, nama, nip, unit_kerja, jabatan, pangkat_golongan,
            telepon, email, foto_avatar, username, password, role
          FROM pegawai
          WHERE LOWER(nip) = ${cleanId}
             OR LOWER(COALESCE(username, '')) = ${cleanId}
             OR LOWER(COALESCE(email, '')) = ${cleanId}
             OR LOWER(SPLIT_PART(COALESCE(email, ''), '@', 1)) = ${cleanId}
          ORDER BY
            CASE
              WHEN LOWER(nip) = ${cleanId} THEN 0
              WHEN LOWER(COALESCE(username, '')) = ${cleanId} THEN 1
              WHEN LOWER(COALESCE(email, '')) = ${cleanId} THEN 2
              ELSE 3
            END,
            id ASC
          LIMIT 1
        `;
        const row = rows[0];
        if (!row || !row.password) return null;
        if (!verifyPassword(plainPassword, row.password)) return null;
        if (!row.password.startsWith('scrypt:')) {
          const upgradedHash = hashPassword(plainPassword);
          await sql`
            UPDATE pegawai
            SET password = ${upgradedHash}, updated_at = NOW()
            WHERE id = ${row.id}
          `;
        }
        return mapRowToPegawai(row);
      }

      reloadPegawaiStorage();
      const inMemoryList = getInMemoryPegawai();
      const matched =
        inMemoryList.find(
          (p) =>
            p.nip.toLowerCase() === cleanId ||
            p.username?.toLowerCase() === cleanId ||
            p.email?.toLowerCase() === cleanId,
        ) ||
        inMemoryList.find(
          (p) => p.email?.toLowerCase().split('@')[0] === cleanId,
        );
      if (!matched || !matched.password) return null;
      if (!verifyPassword(plainPassword, matched.password)) return null;
      if (!matched.password.startsWith('scrypt:')) {
        matched.password = hashPassword(plainPassword);
        savePegawaiStorage();
      }
      return sanitizePegawai(matched);
    },

    verifyPasswordById: async (
      id: string,
      plainPassword: string,
    ): Promise<boolean> => {
      await ctx.ensureInitialized();
      if (!id || !plainPassword) return false;
      const sql = ctx.getSql();
      if (sql) {
        const rows = await sql<{ password: string | null }[]>`
          SELECT password FROM pegawai WHERE id = ${id} LIMIT 1
        `;
        const stored = rows[0]?.password;
        if (!stored || !verifyPassword(plainPassword, stored)) return false;
        if (!stored.startsWith('scrypt:')) {
          await sql`
            UPDATE pegawai
            SET password = ${hashPassword(plainPassword)}, updated_at = NOW()
            WHERE id = ${id}
          `;
        }
        return true;
      }
      reloadPegawaiStorage();
      const found = getInMemoryPegawai().find((p) => p.id === id);
      if (!found || !found.password) return false;
      if (!verifyPassword(plainPassword, found.password)) return false;
      if (!found.password.startsWith('scrypt:')) {
        found.password = hashPassword(plainPassword);
        savePegawaiStorage();
      }
      return true;
    },

    create: async (args: {
      data: Partial<PegawaiEntity>;
    }): Promise<PegawaiEntity> => {
      await ctx.ensureInitialized();
      const nama = (args.data.nama || '').trim();
      const nip = (args.data.nip || '').trim();
      const jabatan = (args.data.jabatan || '').trim();
      const email = args.data.email?.trim() || undefined;
      const resolvedRole = normalizeRole(args.data.role);
      const requiresAccountPassword =
        resolvedRole === 'ADMIN' || resolvedRole === 'SUPER_ADMIN';
      const username =
        args.data.username?.trim().toLowerCase() ||
        deriveUsername(email, nama, nip);
      const rawPassword =
        args.data.password !== undefined ? args.data.password.trim() : '';

      if (!nama || !nip) {
        throw new BadRequestException('Nama dan NIP pegawai wajib diisi.');
      }
      if (!jabatan) {
        throw new BadRequestException('Jabatan pegawai wajib diisi.');
      }
      if (requiresAccountPassword && !rawPassword) {
        throw new BadRequestException(
          'Password akun minimal 6 karakter wajib diisi.',
        );
      }
      if (rawPassword && rawPassword.length < 6) {
        throw new BadRequestException('Password akun minimal 6 karakter.');
      }
      if (
        args.data.fotoAvatar !== undefined &&
        !isSafeAvatarUrl(args.data.fotoAvatar)
      ) {
        throw new BadRequestException('URL foto avatar tidak valid.');
      }

      const hashedPassword = rawPassword ? hashPassword(rawPassword) : '';
      const newPegawai: PegawaiEntity = {
        id:
          typeof args.data.id === 'string' && args.data.id.trim()
            ? args.data.id.trim()
            : `peg-${Date.now()}`,
        nama,
        nip,
        unitKerja: normalizeUnitKerja(args.data.unitKerja),
        jabatan,
        pangkatGolongan: args.data.pangkatGolongan?.trim() || undefined,
        telepon: args.data.telepon?.trim() || undefined,
        email,
        fotoAvatar: args.data.fotoAvatar?.trim() || undefined,
        username,
        password: hashedPassword,
        role: resolvedRole,
      };

      const sql = ctx.getSql();
      if (sql) {
        const existingNip = await sql<{ id: string }[]>`
          SELECT id FROM pegawai WHERE nip = ${newPegawai.nip} LIMIT 1
        `;
        if (existingNip.length > 0) {
          throw new ConflictException(
            `NIP ${newPegawai.nip} sudah terdaftar di database.`,
          );
        }

        if (newPegawai.username) {
          const existingUser = await sql<{ id: string }[]>`
            SELECT id FROM pegawai
            WHERE LOWER(username) = ${newPegawai.username.toLowerCase()}
            LIMIT 1
          `;
          if (existingUser.length > 0) {
            throw new ConflictException(
              `Username "${newPegawai.username}" sudah digunakan oleh pegawai lain.`,
            );
          }
        }

        const rows = await sql<PegawaiDbRow[]>`
          INSERT INTO pegawai (
            id, nama, nip, unit_kerja, jabatan, pangkat_golongan,
            telepon, email, foto_avatar, username, password, role
          ) VALUES (
            ${newPegawai.id},
            ${newPegawai.nama},
            ${newPegawai.nip},
            ${newPegawai.unitKerja},
            ${newPegawai.jabatan},
            ${newPegawai.pangkatGolongan ?? null},
            ${newPegawai.telepon ?? null},
            ${newPegawai.email ?? null},
            ${newPegawai.fotoAvatar ?? null},
            ${newPegawai.username ?? null},
            ${hashedPassword},
            ${newPegawai.role}
          )
          RETURNING
            id, nama, nip, unit_kerja, jabatan, pangkat_golongan,
            telepon, email, foto_avatar, username, password, role
        `;
        return mapRowToPegawai(rows[0]);
      }

      reloadPegawaiStorage();
      const list = getInMemoryPegawai();
      if (list.some((p) => p.nip === newPegawai.nip)) {
        throw new ConflictException(
          `NIP ${newPegawai.nip} sudah terdaftar di database.`,
        );
      }
      if (
        newPegawai.username &&
        list.some(
          (p) =>
            p.username?.toLowerCase() === newPegawai.username?.toLowerCase(),
        )
      ) {
        throw new ConflictException(
          `Username "${newPegawai.username}" sudah digunakan oleh pegawai lain.`,
        );
      }
      list.push(newPegawai);
      savePegawaiStorage();
      return sanitizePegawai(newPegawai);
    },

    update: async (args: {
      where: { id: string };
      data: Partial<PegawaiEntity>;
    }): Promise<PegawaiEntity> => {
      await ctx.ensureInitialized();
      const existing = await findUnique({ where: { id: args.where.id } });
      if (!existing) {
        throw new NotFoundException('Data pegawai tidak ditemukan.');
      }
      const nextRole =
        args.data.role !== undefined
          ? normalizeRole(args.data.role)
          : existing.role;
      if (existing.role === 'SUPER_ADMIN' && nextRole !== 'SUPER_ADMIN') {
        const superAdminCount = await countSuperAdmins();
        if (superAdminCount <= 1) {
          throw new BadRequestException(
            'Minimal harus ada 1 akun Super Admin aktif. Tambahkan Super Admin lain terlebih dahulu sebelum mengubah role ini.',
          );
        }
      }

      const nextNama =
        args.data.nama !== undefined
          ? args.data.nama.trim() || existing.nama
          : existing.nama;
      const nextNip =
        args.data.nip !== undefined
          ? args.data.nip.trim() || existing.nip
          : existing.nip;
      const nextJabatan =
        args.data.jabatan !== undefined
          ? args.data.jabatan.trim() || existing.jabatan
          : existing.jabatan;
      const nextEmail =
        args.data.email !== undefined
          ? args.data.email.trim() || undefined
          : existing.email;
      const nextUsername =
        args.data.username !== undefined
          ? args.data.username.trim().toLowerCase() || existing.username
          : existing.username;
      const trimmedPassword =
        args.data.password !== undefined ? args.data.password.trim() : '';
      if (trimmedPassword && trimmedPassword.length < 6) {
        throw new BadRequestException('Password akun minimal 6 karakter.');
      }
      if (
        args.data.fotoAvatar !== undefined &&
        !isSafeAvatarUrl(args.data.fotoAvatar)
      ) {
        throw new BadRequestException('URL foto avatar tidak valid.');
      }

      const requiresAccountPassword =
        nextRole === 'ADMIN' || nextRole === 'SUPER_ADMIN';

      const sql = ctx.getSql();
      let existingStoredPassword = '';
      if (!trimmedPassword) {
        if (sql) {
          const pwdRows = await sql<{ password: string | null }[]>`
            SELECT password FROM pegawai WHERE id = ${existing.id} LIMIT 1
          `;
          existingStoredPassword = pwdRows[0]?.password ?? '';
        } else {
          reloadPegawaiStorage();
          const inMem = getInMemoryPegawai().find((p) => p.id === existing.id);
          existingStoredPassword = inMem?.password ?? '';
        }
        if (requiresAccountPassword && !existingStoredPassword) {
          throw new BadRequestException(
            'Password akun tidak ditemukan; silakan tetapkan password baru minimal 6 karakter.',
          );
        }
      }
      const nextPassword =
        nextRole === 'PEGAWAI'
          ? ''
          : trimmedPassword
            ? hashPassword(trimmedPassword)
            : existingStoredPassword;

      const updated: PegawaiEntity = {
        ...existing,
        id: existing.id,
        nama: nextNama,
        nip: nextNip,
        unitKerja:
          args.data.unitKerja !== undefined
            ? normalizeUnitKerja(args.data.unitKerja)
            : existing.unitKerja,
        jabatan: nextJabatan,
        pangkatGolongan:
          args.data.pangkatGolongan !== undefined
            ? args.data.pangkatGolongan.trim() || undefined
            : existing.pangkatGolongan,
        telepon:
          args.data.telepon !== undefined
            ? args.data.telepon.trim() || undefined
            : existing.telepon,
        email: nextEmail,
        fotoAvatar:
          args.data.fotoAvatar !== undefined
            ? args.data.fotoAvatar.trim() || undefined
            : existing.fotoAvatar,
        username: nextUsername,
        password: nextPassword,
        role: nextRole,
      };

      if (sql) {
        const duplicateNip = await sql<{ id: string }[]>`
          SELECT id FROM pegawai
          WHERE nip = ${updated.nip} AND id <> ${updated.id}
          LIMIT 1
        `;
        if (duplicateNip.length > 0) {
          throw new ConflictException(
            `NIP ${updated.nip} sudah digunakan oleh pegawai lain.`,
          );
        }

        if (updated.username) {
          const duplicateUsername = await sql<{ id: string }[]>`
            SELECT id FROM pegawai
            WHERE LOWER(username) = ${updated.username.toLowerCase()}
              AND id <> ${updated.id}
            LIMIT 1
          `;
          if (duplicateUsername.length > 0) {
            throw new ConflictException(
              `Username "${updated.username}" sudah digunakan oleh pegawai lain.`,
            );
          }
        }

        const rows = await sql<PegawaiDbRow[]>`
          UPDATE pegawai
          SET
            nama = ${updated.nama},
            nip = ${updated.nip},
            unit_kerja = ${updated.unitKerja},
            jabatan = ${updated.jabatan},
            pangkat_golongan = ${updated.pangkatGolongan ?? null},
            telepon = ${updated.telepon ?? null},
            email = ${updated.email ?? null},
            foto_avatar = ${updated.fotoAvatar ?? null},
            username = ${updated.username ?? null},
            password = ${nextPassword},
            role = ${updated.role},
            updated_at = NOW()
          WHERE id = ${updated.id}
          RETURNING
            id, nama, nip, unit_kerja, jabatan, pangkat_golongan,
            telepon, email, foto_avatar, username, password, role
        `;
        return mapRowToPegawai(rows[0]);
      }

      reloadPegawaiStorage();
      const list = getInMemoryPegawai();
      if (list.some((p) => p.nip === updated.nip && p.id !== updated.id)) {
        throw new ConflictException(
          `NIP ${updated.nip} sudah digunakan oleh pegawai lain.`,
        );
      }
      if (
        updated.username &&
        list.some(
          (p) =>
            p.id !== updated.id &&
            p.username?.toLowerCase() === updated.username?.toLowerCase(),
        )
      ) {
        throw new ConflictException(
          `Username "${updated.username}" sudah digunakan oleh pegawai lain.`,
        );
      }
      const index = list.findIndex((p) => p.id === updated.id);
      if (index !== -1) {
        list[index] = updated;
        savePegawaiStorage();
      }
      return sanitizePegawai(updated);
    },

    delete: async (args: { where: { id: string } }): Promise<PegawaiEntity> => {
      await ctx.ensureInitialized();
      const existing = await findUnique({ where: { id: args.where.id } });
      if (!existing) {
        throw new NotFoundException('Data pegawai tidak ditemukan.');
      }
      if (existing.role === 'SUPER_ADMIN') {
        const superAdminCount = await countSuperAdmins();
        if (superAdminCount <= 1) {
          throw new BadRequestException(
            'Minimal harus ada 1 akun Super Admin aktif. Tambahkan Super Admin lain terlebih dahulu sebelum menghapus akun ini.',
          );
        }
      }

      const sql = ctx.getSql();
      if (sql) {
        const rows = await sql<PegawaiDbRow[]>`
          DELETE FROM pegawai
          WHERE id = ${args.where.id}
          RETURNING
            id, nama, nip, unit_kerja, jabatan, pangkat_golongan,
            telepon, email, foto_avatar, username, password, role
        `;
        if (!rows[0]) {
          throw new NotFoundException('Data pegawai tidak ditemukan.');
        }
        return mapRowToPegawai(rows[0]);
      }

      reloadPegawaiStorage();
      const list = getInMemoryPegawai();
      const index = list.findIndex((p) => p.id === args.where.id);
      if (index === -1) {
        throw new NotFoundException('Data pegawai tidak ditemukan.');
      }
      const removed = list.splice(index, 1)[0];
      savePegawaiStorage();
      return removed;
    },
  };
}
