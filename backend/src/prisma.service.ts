import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import * as dotenv from 'dotenv';
import * as fs from 'fs';
import * as path from 'path';
import postgres from 'postgres';
import {
  DEFAULT_PEGAWAI_SEED,
  NotifikasiEntity,
  PegawaiEntity,
  PengajuanCutiEntity,
  PokjaEntity,
  RoleBackend,
  SuratTugasEntity,
  TemplateSuratEntity,
  UnitKerjaBackend,
} from './common/db-entities';
import {
  buildPegawaiRepository,
  buildSuratTugasRepository,
  buildTemplateSuratRepository,
} from './common/db-primary.repos';
import { ensureDatabaseSchemaAndSeed } from './common/db-schema.util';
import {
  buildCutiRepository,
  buildNotifikasiRepository,
  buildPokjaRepository,
} from './common/db-secondary.repos';
import {
  readJsonArrayFile,
  writeJsonArrayFile,
} from './common/json-file.store';

export type {
  NotifikasiEntity,
  PegawaiEntity,
  PengajuanCutiEntity,
  PokjaEntity,
  RoleBackend,
  SuratTugasEntity,
  TemplateSuratEntity,
  UnitKerjaBackend,
};

const resolveBackendRoot = (): string => {
  const candidates = [
    path.resolve(__dirname, '..'),
    path.resolve(__dirname, '../..'),
    process.cwd(),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'package.json'))) {
      return dir;
    }
  }
  return process.cwd();
};

@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  private pgSql: postgres.Sql | null = null;
  private pgReady = false;
  private initPromise: Promise<void> | null = null;
  private inMemoryTasks: SuratTugasEntity[] = [];
  private inMemoryPegawai: PegawaiEntity[] = [...DEFAULT_PEGAWAI_SEED];
  private readonly backendRoot: string;

  readonly pegawai: ReturnType<typeof buildPegawaiRepository>;
  readonly suratTugas: ReturnType<typeof buildSuratTugasRepository>;
  readonly templateSurat: ReturnType<typeof buildTemplateSuratRepository>;
  readonly cuti: ReturnType<typeof buildCutiRepository>;
  readonly pokja: ReturnType<typeof buildPokjaRepository>;
  readonly notifikasi: ReturnType<typeof buildNotifikasiRepository>;

  constructor() {
    this.backendRoot = resolveBackendRoot();
    dotenv.config({ path: path.join(this.backendRoot, '.env') });
    this.loadTaskStorage();
    this.loadPegawaiStorage();

    const ctx = {
      ensureInitialized: () => this.ensureInitialized(),
      getSql: () => (this.pgReady && this.pgSql ? this.pgSql : null),
      backendRoot: this.backendRoot,
    };

    this.pegawai = buildPegawaiRepository(
      ctx,
      () => this.inMemoryPegawai,
      () => this.loadPegawaiStorage(),
      () => this.savePegawaiStorage(),
    );
    this.suratTugas = buildSuratTugasRepository(
      ctx,
      () => this.inMemoryTasks,
      () => this.loadTaskStorage(),
      () => this.saveTaskStorage(),
    );
    this.templateSurat = buildTemplateSuratRepository(ctx);
    this.cuti = buildCutiRepository(ctx);
    this.pokja = buildPokjaRepository(ctx);
    this.notifikasi = buildNotifikasiRepository(ctx);
  }

  private loadTaskStorage() {
    this.inMemoryTasks = readJsonArrayFile<SuratTugasEntity>(
      this.backendRoot,
      'tasks_storage.json',
    );
  }

  private saveTaskStorage() {
    writeJsonArrayFile(
      this.backendRoot,
      'tasks_storage.json',
      this.inMemoryTasks,
    );
  }

  private loadPegawaiStorage() {
    this.inMemoryPegawai = readJsonArrayFile<PegawaiEntity>(
      this.backendRoot,
      'pegawai_storage.json',
      DEFAULT_PEGAWAI_SEED,
      true,
    );
  }

  private savePegawaiStorage() {
    writeJsonArrayFile(
      this.backendRoot,
      'pegawai_storage.json',
      this.inMemoryPegawai,
    );
  }

  async onModuleInit() {
    await this.ensureInitialized();
  }

  async onModuleDestroy() {
    if (this.pgSql) {
      try {
        await this.pgSql.end({ timeout: 3 });
      } catch {
        // ignore close errors
      }
    }
  }

  private async ensureInitialized(): Promise<void> {
    if (!this.initPromise) {
      this.initPromise = this.initPostgreSQL();
    }
    await this.initPromise;
  }

  private async initPostgreSQL(): Promise<void> {
    const databaseUrl = process.env.DATABASE_URL?.trim();
    if (!databaseUrl || !/^postgres(ql)?:\/\//i.test(databaseUrl)) {
      console.warn(
        '[PostgreSQL] DATABASE_URL PostgreSQL tidak dikonfigurasi. Menggunakan fallback JSON storage lokal.',
      );
      return;
    }

    try {
      const parsedUrl = new URL(databaseUrl);
      parsedUrl.searchParams.delete('schema');
      const sql = postgres(parsedUrl.toString(), {
        max: 10,
        connect_timeout: 5,
        idle_timeout: 20,
        onnotice: () => {},
      });

      await ensureDatabaseSchemaAndSeed(
        sql,
        this.inMemoryPegawai,
        this.inMemoryTasks,
      );

      this.pgSql = sql;
      this.pgReady = true;
      console.log(
        '[PostgreSQL] Terkoneksi dan seluruh tabel database siap digunakan.',
      );
    } catch (error) {
      this.pgReady = false;
      if (this.pgSql) {
        try {
          await this.pgSql.end({ timeout: 1 });
        } catch {
          // ignore
        }
        this.pgSql = null;
      }
      const message = error instanceof Error ? error.message : String(error);
      console.warn(
        `[PostgreSQL] Tidak dapat terhubung (${message}). Menggunakan fallback JSON storage lokal.`,
      );
    }
  }
}
