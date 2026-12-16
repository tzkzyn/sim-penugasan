import postgres from 'postgres';
import { hashPassword } from '../modules/auth/crypto.util';
import {
  PegawaiEntity,
  SuratTugasEntity,
  asText,
  deriveUsername,
  normalizeRole,
} from './db-entities';

/**
 * Ensures all 6 PostgreSQL tables exist with tightened VARCHAR types and seeds initial data.
 */
export async function ensureDatabaseSchemaAndSeed(
  sql: postgres.Sql,
  inMemoryPegawai: PegawaiEntity[],
  inMemoryTasks: SuratTugasEntity[],
): Promise<void> {
  await sql`SELECT 1`;

  await sql`
    CREATE TABLE IF NOT EXISTS pegawai (
      id VARCHAR(40) PRIMARY KEY,
      nama VARCHAR(120) NOT NULL,
      nip VARCHAR(25) NOT NULL UNIQUE,
      pangkat VARCHAR(60),
      golongan VARCHAR(30),
      jabatan VARCHAR(120) NOT NULL,
      username VARCHAR(50),
      password VARCHAR(180) NOT NULL DEFAULT '',
      role VARCHAR(20) NOT NULL DEFAULT 'PEGAWAI',
      token_version INTEGER NOT NULL DEFAULT 1,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    ALTER TABLE pegawai
      ADD COLUMN IF NOT EXISTS pangkat VARCHAR(60),
      ADD COLUMN IF NOT EXISTS golongan VARCHAR(30),
      ADD COLUMN IF NOT EXISTS password VARCHAR(180) NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 1
  `;

  if (process.env.RUN_LEGACY_CLEANUP === 'true') {
    await sql`
      DO $$
      BEGIN
        IF EXISTS (
          SELECT 1
          FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'pegawai' AND column_name = 'pangkat_golongan'
        ) THEN
          UPDATE pegawai
          SET pangkat = COALESCE(NULLIF(pangkat, ''), pangkat_golongan)
          WHERE pangkat_golongan IS NOT NULL AND pangkat_golongan <> '';
        END IF;
      END $$;
    `;

    await sql`
      ALTER TABLE pegawai
        DROP COLUMN IF EXISTS unit_kerja,
        DROP COLUMN IF EXISTS pangkat_golongan,
        DROP COLUMN IF EXISTS telepon,
        DROP COLUMN IF EXISTS email,
        DROP COLUMN IF EXISTS foto_avatar
    `;
  }

  await sql`
    ALTER TABLE pegawai
      ALTER COLUMN id TYPE VARCHAR(40),
      ALTER COLUMN nama TYPE VARCHAR(120) USING LEFT(nama, 120),
      ALTER COLUMN nip TYPE VARCHAR(25) USING LEFT(nip, 25),
      ALTER COLUMN pangkat TYPE VARCHAR(60) USING LEFT(pangkat, 60),
      ALTER COLUMN golongan TYPE VARCHAR(30) USING LEFT(golongan, 30),
      ALTER COLUMN jabatan TYPE VARCHAR(120) USING LEFT(jabatan, 120),
      ALTER COLUMN username TYPE VARCHAR(50) USING LEFT(username, 50),
      ALTER COLUMN password TYPE VARCHAR(180) USING LEFT(password, 180),
      ALTER COLUMN role TYPE VARCHAR(20) USING LEFT(role, 20)
  `;

  await sql`
    CREATE UNIQUE INDEX IF NOT EXISTS pegawai_username_lower_unique
    ON pegawai (LOWER(username))
    WHERE username IS NOT NULL AND username <> ''
  `;

  await sql`
    DELETE FROM pegawai
    WHERE UPPER(role) NOT IN ('ADMIN', 'SUPER_ADMIN', 'PEGAWAI')
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS surat_tugas (
      id VARCHAR(40) PRIMARY KEY,
      nomor_surat VARCHAR(80) NOT NULL,
      perihal VARCHAR(200) NOT NULL,
      unit_kerja VARCHAR(20) NOT NULL,
      tanggal_mulai VARCHAR(15) NOT NULL,
      tanggal_selesai VARCHAR(15) NOT NULL,
      lokasi_penugasan VARCHAR(200) NOT NULL,
      status VARCHAR(30) NOT NULL DEFAULT 'DRAFT',
      payload JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    ALTER TABLE surat_tugas
      ALTER COLUMN id TYPE VARCHAR(40),
      ALTER COLUMN nomor_surat TYPE VARCHAR(80) USING LEFT(nomor_surat, 80),
      ALTER COLUMN perihal TYPE VARCHAR(200) USING LEFT(perihal, 200),
      ALTER COLUMN unit_kerja TYPE VARCHAR(20) USING LEFT(unit_kerja, 20),
      ALTER COLUMN tanggal_mulai TYPE VARCHAR(15) USING LEFT(tanggal_mulai, 15),
      ALTER COLUMN tanggal_selesai TYPE VARCHAR(15) USING LEFT(tanggal_selesai, 15),
      ALTER COLUMN lokasi_penugasan TYPE VARCHAR(200) USING LEFT(lokasi_penugasan, 200),
      ALTER COLUMN status TYPE VARCHAR(30) USING LEFT(status, 30)
  `;

  if (process.env.RUN_LEGACY_CLEANUP === 'true') {
    await sql`
      DROP TABLE IF EXISTS template_surat CASCADE
    `;

    await sql`
      DROP TABLE IF EXISTS pengajuan_cuti CASCADE
    `;
  }

  await sql`
    CREATE TABLE IF NOT EXISTS pokja (
      id VARCHAR(40) PRIMARY KEY,
      kode VARCHAR(20) NOT NULL UNIQUE,
      nama VARCHAR(120) NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    ALTER TABLE pokja
      ALTER COLUMN id TYPE VARCHAR(40),
      ALTER COLUMN kode TYPE VARCHAR(20) USING LEFT(kode, 20),
      ALTER COLUMN nama TYPE VARCHAR(120) USING LEFT(nama, 120)
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS notifikasi (
      id VARCHAR(40) PRIMARY KEY,
      target_role VARCHAR(20) NOT NULL,
      target_user_id VARCHAR(80),
      target_nip VARCHAR(40),
      title VARCHAR(150) NOT NULL,
      description TEXT NOT NULL,
      time_label VARCHAR(40) NOT NULL,
      unread BOOLEAN NOT NULL DEFAULT TRUE,
      category VARCHAR(20) NOT NULL DEFAULT 'SISTEM',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    ALTER TABLE notifikasi
      ADD COLUMN IF NOT EXISTS target_user_id VARCHAR(80),
      ADD COLUMN IF NOT EXISTS target_nip VARCHAR(40),
      ALTER COLUMN id TYPE VARCHAR(40),
      ALTER COLUMN target_role TYPE VARCHAR(20) USING LEFT(target_role, 20),
      ALTER COLUMN title TYPE VARCHAR(150) USING LEFT(title, 150),
      ALTER COLUMN time_label TYPE VARCHAR(40) USING LEFT(time_label, 40),
      ALTER COLUMN category TYPE VARCHAR(20) USING LEFT(category, 20)
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS audit_log (
      id VARCHAR(50) PRIMARY KEY,
      actor_id VARCHAR(40),
      actor_nama VARCHAR(120),
      actor_role VARCHAR(20),
      action VARCHAR(50) NOT NULL,
      target_type VARCHAR(40),
      target_id VARCHAR(60),
      detail TEXT,
      ip_address VARCHAR(80),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE INDEX IF NOT EXISTS idx_audit_log_created_at
    ON audit_log (created_at DESC)
  `;

  const [{ total: pegawaiCount }] = await sql<[{ total: number }]>`
    SELECT COUNT(*)::int AS total FROM pegawai
  `;

  if (pegawaiCount === 0 && inMemoryPegawai.length > 0) {
    for (const p of inMemoryPegawai) {
      const seedUsername =
        p.username?.trim().toLowerCase() ||
        deriveUsername(undefined, p.nama, p.nip);
      await sql`
        INSERT INTO pegawai (
          id, nama, nip, pangkat, golongan, jabatan, username, password, role
        ) VALUES (
          ${p.id},
          ${p.nama},
          ${p.nip},
          ${p.pangkat ?? null},
          ${p.golongan ?? null},
          ${p.jabatan},
          ${seedUsername},
          ${p.password ? hashPassword(p.password) : ''},
          ${normalizeRole(p.role)}
        )
        ON CONFLICT (id) DO NOTHING
      `;
    }
  }

  const plainPasswordRows = await sql<{ id: string; password: string }[]>`
    SELECT id, password
    FROM pegawai
    WHERE password IS NOT NULL AND password <> '' AND password NOT LIKE 'scrypt:%'
  `;
  for (const row of plainPasswordRows) {
    await sql`
      UPDATE pegawai
      SET password = ${hashPassword(row.password)}, updated_at = NOW()
      WHERE id = ${row.id}
    `;
  }

  const [{ total: taskCount }] = await sql<[{ total: number }]>`
    SELECT COUNT(*)::int AS total FROM surat_tugas
  `;

  if (taskCount === 0 && inMemoryTasks.length > 0) {
    for (const task of inMemoryTasks) {
      const id =
        typeof task.id === 'string' && task.id.trim()
          ? task.id.trim()
          : `st-${Date.now()}`;
      await sql`
        INSERT INTO surat_tugas (
          id, nomor_surat, perihal, unit_kerja, tanggal_mulai,
          tanggal_selesai, lokasi_penugasan, status, payload
        ) VALUES (
          ${id},
          ${asText(task.nomorSurat)},
          ${asText(task.perihal)},
          ${asText(task.unitKerja, 'RBI')},
          ${asText(task.tanggalMulai)},
          ${asText(task.tanggalSelesai)},
          ${asText(task.lokasiPenugasan)},
          ${asText(task.status, 'DRAFT')},
          ${sql.json(task as postgres.JSONValue)}
        )
        ON CONFLICT (id) DO NOTHING
      `;
    }
  }
}
