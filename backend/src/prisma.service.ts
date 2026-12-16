import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import * as dotenv from 'dotenv';
import * as fs from 'fs';
import * as path from 'path';
import postgres from 'postgres';
import {
  NotifikasiEntity,
  PegawaiEntity,
  PokjaEntity,
  RoleBackend,
  SuratTugasEntity,
  UnitKerjaBackend,
} from './common/db-entities';
import {
  buildPegawaiRepository,
  buildSuratTugasRepository,
} from './common/db-primary.repos';
import { ensureDatabaseSchemaAndSeed } from './common/db-schema.util';
import {
  buildAuditLogRepository,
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
  PokjaEntity,
  RoleBackend,
  SuratTugasEntity,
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
  private inMemoryPegawai: PegawaiEntity[] = [];
  private readonly backendRoot: string;

  readonly pegawai: ReturnType<typeof buildPegawaiRepository>;
  readonly suratTugas: ReturnType<typeof buildSuratTugasRepository>;
  readonly pokja: ReturnType<typeof buildPokjaRepository>;
  readonly notifikasi: ReturnType<typeof buildNotifikasiRepository>;
  readonly auditLog: ReturnType<typeof buildAuditLogRepository>;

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
    this.pokja = buildPokjaRepository(ctx);
    this.notifikasi = buildNotifikasiRepository(ctx);
    this.auditLog = buildAuditLogRepository(ctx);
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
    const isProduction = process.env.NODE_ENV === 'production';
    const databaseUrl = process.env.DATABASE_URL?.trim();
    if (!databaseUrl || !/^postgres(ql)?:\/\//i.test(databaseUrl)) {
      if (isProduction) {
        throw new Error(
          'DATABASE_URL PostgreSQL wajib dikonfigurasi saat NODE_ENV=production. Fallback JSON storage lokal dinonaktifkan di production.',
        );
      }
      console.warn(
        '[PostgreSQL] DATABASE_URL PostgreSQL tidak dikonfigurasi. Menggunakan fallback JSON storage lokal.',
      );
      return;
    }

    try {
      const parsedUrl = new URL(databaseUrl);
      if (isProduction) {
        const databasePassword = decodeURIComponent(parsedUrl.password).trim();
        if (
          !databasePassword ||
          ['postgres', 'postgres123', 'password', 'admin'].includes(
            databasePassword.toLowerCase(),
          )
        ) {
          throw new Error(
            'Password database production masih kosong atau memakai nilai default. Gunakan password acak yang kuat.',
          );
        }
      }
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
      if (isProduction) {
        throw new Error(
          `[PostgreSQL] Startup production dibatalkan: ${message}`,
        );
      }
      console.warn(
        `[PostgreSQL] Tidak dapat terhubung (${message}). Menggunakan fallback JSON storage lokal.`,
      );
    }
  }
}
