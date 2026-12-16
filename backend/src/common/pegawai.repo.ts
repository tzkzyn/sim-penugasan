import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import {
  getPasswordPolicyError,
  hashPassword,
  verifyPassword,
} from '../modules/auth/crypto.util';
import {
  PegawaiDbRow,
  PegawaiEntity,
  deriveUsername,
  mapRowToPegawai,
  normalizeRole,
  sanitizePegawai,
} from './db-entities';
import { DbContextAccessor } from './db-secondary.repos';

const PEGAWAI_FIELD_LIMITS: Record<string, number> = {
  nama: 120,
  nip: 25,
  jabatan: 120,
  pangkat: 60,
  golongan: 30,
  username: 50,
};

const readOptionalText = (value: unknown, field: string): string | undefined => {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') {
    throw new BadRequestException(`Field ${field} harus berupa teks.`);
  }
  return value.trim();
};

const assertFieldLength = (
  value: string | undefined,
  field: string,
): void => {
  const limit = PEGAWAI_FIELD_LIMITS[field];
  if (limit && value && value.length > limit) {
    throw new BadRequestException(
      `Field ${field} maksimal ${limit} karakter.`,
    );
  }
};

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
          id, nama, nip, pangkat, golongan, jabatan, username, password, role, token_version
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
            id, nama, nip, pangkat, golongan, jabatan, username, password, role, token_version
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
            id, nama, nip, pangkat, golongan, jabatan, username, password, role, token_version
          FROM pegawai
          WHERE LOWER(nip) = ${cleanId}
             OR LOWER(COALESCE(username, '')) = ${cleanId}
          ORDER BY
            CASE
              WHEN LOWER(nip) = ${cleanId} THEN 0
              WHEN LOWER(COALESCE(username, '')) = ${cleanId} THEN 1
              ELSE 2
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
      const matched = inMemoryList.find(
        (p) =>
          p.nip.toLowerCase() === cleanId ||
          p.username?.toLowerCase() === cleanId,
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
      const nama = readOptionalText(args.data.nama, 'nama') || '';
      const nip = readOptionalText(args.data.nip, 'nip') || '';
      const jabatan = readOptionalText(args.data.jabatan, 'jabatan') || '';
      const pangkat =
        readOptionalText(args.data.pangkat, 'pangkat') || undefined;
      const golongan =
        readOptionalText(args.data.golongan, 'golongan') || undefined;
      const roleText = readOptionalText(args.data.role, 'role');
      const resolvedRole = normalizeRole(roleText);
      const requiresAccountPassword =
        resolvedRole === 'ADMIN' || resolvedRole === 'SUPER_ADMIN';
      const username =
        (readOptionalText(args.data.username, 'username') || '').toLowerCase() ||
        deriveUsername(undefined, nama, nip);
      const rawPassword = readOptionalText(args.data.password, 'password') || '';

      assertFieldLength(nama, 'nama');
      assertFieldLength(nip, 'nip');
      assertFieldLength(jabatan, 'jabatan');
      assertFieldLength(pangkat, 'pangkat');
      assertFieldLength(golongan, 'golongan');
      assertFieldLength(username, 'username');

      if (!nama || !nip) {
        throw new BadRequestException('Nama dan NIP pegawai wajib diisi.');
      }
      if (!jabatan) {
        throw new BadRequestException('Jabatan pegawai wajib diisi.');
      }
      if (requiresAccountPassword && !rawPassword) {
        throw new BadRequestException(
          'Password akun minimal 8 karakter (kombinasi huruf dan angka) wajib diisi.',
        );
      }
      if (rawPassword) {
        const pwdError = getPasswordPolicyError(rawPassword);
        if (pwdError) {
          throw new BadRequestException(pwdError);
        }
      }

      const hashedPassword = rawPassword ? hashPassword(rawPassword) : '';
      const newPegawai: PegawaiEntity = {
        id:
          typeof args.data.id === 'string' && args.data.id.trim()
            ? args.data.id.trim()
            : `peg-${Date.now()}`,
        nama,
        nip,
        pangkat,
        golongan,
        jabatan,
        username,
        password: hashedPassword,
        role: resolvedRole,
        tokenVersion: 1,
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
               OR LOWER(nip) = ${newPegawai.username.toLowerCase()}
            LIMIT 1
          `;
          if (existingUser.length > 0) {
            throw new ConflictException(
              `Username "${newPegawai.username}" sudah digunakan atau bertabrakan dengan NIP pegawai lain.`,
            );
          }
        }

        const rows = await sql<PegawaiDbRow[]>`
          INSERT INTO pegawai (
            id, nama, nip, pangkat, golongan, jabatan, username, password, role, token_version
          ) VALUES (
            ${newPegawai.id},
            ${newPegawai.nama},
            ${newPegawai.nip},
            ${newPegawai.pangkat ?? null},
            ${newPegawai.golongan ?? null},
            ${newPegawai.jabatan},
            ${newPegawai.username ?? null},
            ${hashedPassword},
            ${newPegawai.role},
            1
          )
          RETURNING
            id, nama, nip, pangkat, golongan, jabatan, username, password, role, token_version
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
            p.username?.toLowerCase() === newPegawai.username?.toLowerCase() ||
            p.nip.toLowerCase() === newPegawai.username?.toLowerCase(),
        )
      ) {
        throw new ConflictException(
          `Username "${newPegawai.username}" sudah digunakan atau bertabrakan dengan NIP pegawai lain.`,
        );
      }
      list.push(newPegawai);
      savePegawaiStorage();
      return sanitizePegawai(newPegawai);
    },

    createBulk: async (args: {
      items: (Partial<PegawaiEntity> & { rowNumber?: number })[];
    }): Promise<{
      inserted: PegawaiEntity[];
      skipped: { row: number; nama: string; nip: string; reason: string }[];
    }> => {
      await ctx.ensureInitialized();
      const rawItems = Array.isArray(args.items) ? args.items : [];
      if (rawItems.length === 0) {
        throw new BadRequestException('Data import pegawai tidak boleh kosong.');
      }

      const sql = ctx.getSql();
      const existingNips = new Set<string>();
      const existingUsernames = new Set<string>();

      if (sql) {
        const existingRows = await sql<{ nip: string; username: string | null }[]>`
          SELECT nip, username FROM pegawai
        `;
        for (const row of existingRows) {
          if (row.nip) existingNips.add(row.nip.trim());
          if (row.username) existingUsernames.add(row.username.trim().toLowerCase());
        }
      } else {
        reloadPegawaiStorage();
        for (const p of getInMemoryPegawai()) {
          if (p.nip) existingNips.add(p.nip.trim());
          if (p.username) existingUsernames.add(p.username.trim().toLowerCase());
        }
      }

      const inserted: PegawaiEntity[] = [];
      const skipped: { row: number; nama: string; nip: string; reason: string }[] = [];
      const batchNipRow = new Map<string, number>();
      const baseTs = Date.now();

      for (let i = 0; i < rawItems.length; i++) {
        const item = rawItems[i] || {};
        const rowNum =
          typeof item.rowNumber === 'number' && Number.isFinite(item.rowNumber)
            ? item.rowNumber
            : i + 1;
        const nama = typeof item.nama === 'string' ? item.nama.trim() : '';
        const nip = typeof item.nip === 'string' ? item.nip.trim() : '';
        const jabatan =
          typeof item.jabatan === 'string' ? item.jabatan.trim() : '';
        const pangkat =
          typeof item.pangkat === 'string' ? item.pangkat.trim() || undefined : undefined;
        const golongan =
          typeof item.golongan === 'string' ? item.golongan.trim() || undefined : undefined;

        if (!nama || !nip || !jabatan) {
          skipped.push({
            row: rowNum,
            nama: nama || '-',
            nip: nip || '-',
            reason: 'Nama, NIP, dan Jabatan wajib diisi.',
          });
          continue;
        }

        const invalidField = (
          [
            ['nama', nama],
            ['nip', nip],
            ['jabatan', jabatan],
            ['pangkat', pangkat],
            ['golongan', golongan],
          ] as const
        ).find(([field, value]) => {
          const limit = PEGAWAI_FIELD_LIMITS[field];
          return Boolean(limit && value && value.length > limit);
        });
        if (invalidField) {
          const limit = PEGAWAI_FIELD_LIMITS[invalidField[0]];
          skipped.push({
            row: rowNum,
            nama,
            nip,
            reason: `Field ${invalidField[0]} maksimal ${limit} karakter.`,
          });
          continue;
        }

        if (batchNipRow.has(nip)) {
          skipped.push({
            row: rowNum,
            nama,
            nip,
            reason: `NIP ${nip} tidak boleh sama (duplikat dengan baris ${batchNipRow.get(nip)} di file).`,
          });
          continue;
        }
        batchNipRow.set(nip, rowNum);

        if (existingNips.has(nip)) {
          skipped.push({
            row: rowNum,
            nama,
            nip,
            reason: `NIP ${nip} sudah terdaftar di database.`,
          });
          continue;
        }

        let candidateUsername = deriveUsername(undefined, nama, nip);
        if (existingUsernames.has(candidateUsername)) {
          candidateUsername = `${candidateUsername}.${nip.toLowerCase()}`;
        }
        if (existingUsernames.has(candidateUsername)) {
          candidateUsername = `${candidateUsername}.${rowNum}`;
        }
        candidateUsername = candidateUsername.slice(0, 50);

        const newPegawai: PegawaiEntity = {
          id: `peg-${baseTs}-${i}`,
          nama,
          nip,
          pangkat,
          golongan,
          jabatan,
          username: candidateUsername,
          password: '',
          role: 'PEGAWAI',
        };

        if (sql) {
          const rows = await sql<PegawaiDbRow[]>`
            INSERT INTO pegawai (
              id, nama, nip, pangkat, golongan, jabatan, username, password, role
            ) VALUES (
              ${newPegawai.id},
              ${newPegawai.nama},
              ${newPegawai.nip},
              ${newPegawai.pangkat ?? null},
              ${newPegawai.golongan ?? null},
              ${newPegawai.jabatan},
              ${newPegawai.username ?? null},
              '',
              'PEGAWAI'
            )
            RETURNING
              id, nama, nip, pangkat, golongan, jabatan, username, password, role
          `;
          inserted.push(mapRowToPegawai(rows[0]));
        } else {
          getInMemoryPegawai().push(newPegawai);
          inserted.push(sanitizePegawai(newPegawai));
        }

        existingNips.add(nip);
        existingUsernames.add(candidateUsername);
      }

      if (!sql && inserted.length > 0) {
        savePegawaiStorage();
      }

      return { inserted, skipped };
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
      const roleText = readOptionalText(args.data.role, 'role');
      const nextRole =
        roleText !== undefined
          ? normalizeRole(roleText)
          : existing.role;
      if (existing.role === 'SUPER_ADMIN' && nextRole !== 'SUPER_ADMIN') {
        const superAdminCount = await countSuperAdmins();
        if (superAdminCount <= 1) {
          throw new BadRequestException(
            'Minimal harus ada 1 akun Super Admin aktif. Tambahkan Super Admin lain terlebih dahulu sebelum mengubah role ini.',
          );
        }
      }

      const namaText = readOptionalText(args.data.nama, 'nama');
      const nipText = readOptionalText(args.data.nip, 'nip');
      const jabatanText = readOptionalText(args.data.jabatan, 'jabatan');
      const usernameText = readOptionalText(args.data.username, 'username');
      const pangkatText = readOptionalText(args.data.pangkat, 'pangkat');
      const golonganText = readOptionalText(args.data.golongan, 'golongan');
      const nextNama =
        namaText !== undefined
          ? namaText || existing.nama
          : existing.nama;
      const nextNip =
        nipText !== undefined ? nipText || existing.nip : existing.nip;
      const nextJabatan =
        jabatanText !== undefined
          ? jabatanText || existing.jabatan
          : existing.jabatan;
      const nextUsername =
        usernameText !== undefined
          ? usernameText.toLowerCase() || existing.username
          : existing.username;
      const trimmedPassword =
        readOptionalText(args.data.password, 'password') || '';

      assertFieldLength(nextNama, 'nama');
      assertFieldLength(nextNip, 'nip');
      assertFieldLength(nextJabatan, 'jabatan');
      assertFieldLength(nextUsername, 'username');
      assertFieldLength(pangkatText, 'pangkat');
      assertFieldLength(golonganText, 'golongan');
      if (trimmedPassword) {
        const pwdError = getPasswordPolicyError(trimmedPassword);
        if (pwdError) {
          throw new BadRequestException(pwdError);
        }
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
            'Password akun tidak ditemukan; silakan tetapkan password baru minimal 8 karakter (kombinasi huruf dan angka).',
          );
        }
      }
      const nextPassword =
        nextRole === 'PEGAWAI'
          ? ''
          : trimmedPassword
            ? hashPassword(trimmedPassword)
            : existingStoredPassword;

      const shouldBumpTokenVersion =
        Boolean(trimmedPassword) ||
        nextRole !== existing.role ||
        nextUsername !== existing.username;
      const explicitTokenVersion =
        typeof args.data.tokenVersion === 'number' &&
        Number.isFinite(args.data.tokenVersion)
          ? Math.max(1, Math.trunc(args.data.tokenVersion))
          : undefined;
      const nextTokenVersion =
        explicitTokenVersion ??
        (existing.tokenVersion ?? 1) + (shouldBumpTokenVersion ? 1 : 0);

      const updated: PegawaiEntity = {
        ...existing,
        id: existing.id,
        nama: nextNama,
        nip: nextNip,
        pangkat:
          pangkatText !== undefined
            ? pangkatText || undefined
            : existing.pangkat,
        golongan:
          golonganText !== undefined
            ? golonganText || undefined
            : existing.golongan,
        jabatan: nextJabatan,
        username: nextUsername,
        password: nextPassword,
        role: nextRole,
        tokenVersion: nextTokenVersion,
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
            WHERE (
              LOWER(username) = ${updated.username.toLowerCase()}
              OR LOWER(nip) = ${updated.username.toLowerCase()}
            )
              AND id <> ${updated.id}
            LIMIT 1
          `;
          if (duplicateUsername.length > 0) {
            throw new ConflictException(
              `Username "${updated.username}" sudah digunakan atau bertabrakan dengan NIP pegawai lain.`,
            );
          }
        }

        const rows = await sql<PegawaiDbRow[]>`
          UPDATE pegawai
          SET
            nama = ${updated.nama},
            nip = ${updated.nip},
            pangkat = ${updated.pangkat ?? null},
            golongan = ${updated.golongan ?? null},
            jabatan = ${updated.jabatan},
            username = ${updated.username ?? null},
            password = ${nextPassword},
            role = ${updated.role},
            token_version = ${nextTokenVersion},
            updated_at = NOW()
          WHERE id = ${updated.id}
          RETURNING
            id, nama, nip, pangkat, golongan, jabatan, username, password, role, token_version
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
            (p.username?.toLowerCase() === updated.username?.toLowerCase() ||
              p.nip.toLowerCase() === updated.username?.toLowerCase()),
        )
      ) {
        throw new ConflictException(
          `Username "${updated.username}" sudah digunakan atau bertabrakan dengan NIP pegawai lain.`,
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
            id, nama, nip, pangkat, golongan, jabatan, username, password, role, token_version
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
