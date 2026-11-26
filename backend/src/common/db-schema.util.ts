import postgres from 'postgres';
import { hashPassword } from '../modules/auth/crypto.util';
import {
  DEFAULT_PEGAWAI_SEED,
  DEFAULT_POKJA_SEED,
  PegawaiEntity,
  SuratTugasEntity,
  asText,
  deriveUsername,
  normalizeRole,
  normalizeUnitKerja,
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
      unit_kerja VARCHAR(20) NOT NULL,
      jabatan VARCHAR(120) NOT NULL,
      pangkat_golongan VARCHAR(50),
      telepon VARCHAR(20),
      email VARCHAR(100),
      foto_avatar TEXT,
      username VARCHAR(50),
      password VARCHAR(180) NOT NULL DEFAULT 'password123',
      role VARCHAR(20) NOT NULL DEFAULT 'USER',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    ALTER TABLE pegawai
      ADD COLUMN IF NOT EXISTS password VARCHAR(180) NOT NULL DEFAULT 'password123'
  `;

  await sql`
    ALTER TABLE pegawai
      ALTER COLUMN id TYPE VARCHAR(40),
      ALTER COLUMN nama TYPE VARCHAR(120) USING LEFT(nama, 120),
      ALTER COLUMN nip TYPE VARCHAR(25) USING LEFT(nip, 25),
      ALTER COLUMN unit_kerja TYPE VARCHAR(20) USING LEFT(unit_kerja, 20),
      ALTER COLUMN jabatan TYPE VARCHAR(120) USING LEFT(jabatan, 120),
      ALTER COLUMN pangkat_golongan TYPE VARCHAR(50) USING LEFT(pangkat_golongan, 50),
      ALTER COLUMN telepon TYPE VARCHAR(20) USING LEFT(telepon, 20),
      ALTER COLUMN email TYPE VARCHAR(100) USING LEFT(email, 100),
      ALTER COLUMN username TYPE VARCHAR(50) USING LEFT(username, 50),
      ALTER COLUMN password TYPE VARCHAR(180) USING LEFT(password, 180),
      ALTER COLUMN role TYPE VARCHAR(20) USING LEFT(role, 20)
  `;

  await sql`
    UPDATE pegawai
    SET username = LOWER(SPLIT_PART(email, '@', 1))
    WHERE (username IS NULL OR username = '')
      AND email IS NOT NULL
      AND email LIKE '%@%'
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

  await sql`
    CREATE TABLE IF NOT EXISTS template_surat (
      id VARCHAR(40) PRIMARY KEY,
      nama_template VARCHAR(150) NOT NULL,
      kategori_template VARCHAR(30) NOT NULL DEFAULT 'INDIVIDU',
      aktif BOOLEAN NOT NULL DEFAULT TRUE,
      payload JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    ALTER TABLE template_surat
      ALTER COLUMN id TYPE VARCHAR(40),
      ALTER COLUMN nama_template TYPE VARCHAR(150) USING LEFT(nama_template, 150),
      ALTER COLUMN kategori_template TYPE VARCHAR(30) USING LEFT(kategori_template, 30)
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS pengajuan_cuti (
      id VARCHAR(40) PRIMARY KEY,
      nip VARCHAR(25) NOT NULL,
      nama VARCHAR(120) NOT NULL,
      unit_kerja VARCHAR(20) NOT NULL,
      jenis VARCHAR(20) NOT NULL,
      mulai VARCHAR(15) NOT NULL,
      selesai VARCHAR(15) NOT NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'MENUNGGU',
      payload JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    ALTER TABLE pengajuan_cuti
      ALTER COLUMN id TYPE VARCHAR(40),
      ALTER COLUMN nip TYPE VARCHAR(25) USING LEFT(nip, 25),
      ALTER COLUMN nama TYPE VARCHAR(120) USING LEFT(nama, 120),
      ALTER COLUMN unit_kerja TYPE VARCHAR(20) USING LEFT(unit_kerja, 20),
      ALTER COLUMN jenis TYPE VARCHAR(20) USING LEFT(jenis, 20),
      ALTER COLUMN mulai TYPE VARCHAR(15) USING LEFT(mulai, 15),
      ALTER COLUMN selesai TYPE VARCHAR(15) USING LEFT(selesai, 15),
      ALTER COLUMN status TYPE VARCHAR(20) USING LEFT(status, 20)
  `;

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

  for (const seedPokja of DEFAULT_POKJA_SEED) {
    await sql`
      INSERT INTO pokja (id, kode, nama)
      SELECT ${seedPokja.id}, ${seedPokja.kode}, ${seedPokja.nama}
      WHERE NOT EXISTS (
        SELECT 1 FROM pokja
        WHERE id = ${seedPokja.id} OR LOWER(kode) = LOWER(${seedPokja.kode})
      )
    `;
  }

  await sql`
    CREATE TABLE IF NOT EXISTS notifikasi (
      id VARCHAR(40) PRIMARY KEY,
      target_role VARCHAR(20) NOT NULL,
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
      ALTER COLUMN id TYPE VARCHAR(40),
      ALTER COLUMN target_role TYPE VARCHAR(20) USING LEFT(target_role, 20),
      ALTER COLUMN title TYPE VARCHAR(150) USING LEFT(title, 150),
      ALTER COLUMN time_label TYPE VARCHAR(40) USING LEFT(time_label, 40),
      ALTER COLUMN category TYPE VARCHAR(20) USING LEFT(category, 20)
  `;

  const [{ total: pegawaiCount }] = await sql<[{ total: number }]>`
    SELECT COUNT(*)::int AS total FROM pegawai
  `;

  if (pegawaiCount === 0) {
    const seedSource =
      inMemoryPegawai.length > 0 ? inMemoryPegawai : DEFAULT_PEGAWAI_SEED;
    for (const p of seedSource) {
      const seedUsername =
        p.username?.trim().toLowerCase() ||
        deriveUsername(p.email, p.nama, p.nip);
      await sql`
        INSERT INTO pegawai (
          id, nama, nip, unit_kerja, jabatan, pangkat_golongan,
          telepon, email, foto_avatar, username, password, role
        ) VALUES (
          ${p.id},
          ${p.nama},
          ${p.nip},
          ${normalizeUnitKerja(p.unitKerja)},
          ${p.jabatan},
          ${p.pangkatGolongan ?? null},
          ${p.telepon ?? null},
          ${p.email ?? null},
          ${p.fotoAvatar ?? null},
          ${seedUsername},
          ${hashPassword(p.password || 'password123')},
          ${normalizeRole(p.role)}
        )
        ON CONFLICT (id) DO NOTHING
      `;
    }
  }

  await sql`
    UPDATE pegawai
    SET role = 'USER', updated_at = NOW()
    WHERE id IN ('peg-04', 'peg-05') AND role <> 'USER'
  `;

  const plainPasswordRows = await sql<{ id: string; password: string }[]>`
    SELECT id, password
    FROM pegawai
    WHERE password IS NOT NULL AND password NOT LIKE 'scrypt:%'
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
