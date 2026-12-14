import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { type PegawaiEntity, PrismaService } from '../../prisma.service';
import { signJwt } from './crypto.util';

const MAX_LOGIN_ATTEMPTS = 3;
const MAX_IP_LOGIN_ATTEMPTS = 15;
const LOCK_DURATION_MS = 30_000;
const ATTEMPT_IDLE_TTL_MS = 5 * 60_000;
const MAX_ATTEMPT_CACHE_SIZE = 500;
const HARD_MAX_ATTEMPT_CACHE_SIZE = MAX_ATTEMPT_CACHE_SIZE * 4;

interface LoginAttemptRecord {
  count: number;
  lockUntil: number;
  lastAttemptAt: number;
}

@Injectable()
export class AuthService {
  private readonly loginAttempts = new Map<string, LoginAttemptRecord>();

  constructor(private readonly prisma: PrismaService) {}

  private checkAttemptLock(bucketKey: string, now: number): void {
    const record = this.loginAttempts.get(bucketKey);
    if (record && record.lockUntil > now) {
      const remainingSec = Math.ceil((record.lockUntil - now) / 1000);
      throw new HttpException(
        `Terlalu banyak percobaan login gagal. Coba lagi dalam ${remainingSec} detik.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private recordFailedAttempt(
    bucketKey: string,
    maxAttempts: number,
    now: number,
  ): void {
    const existing = this.loginAttempts.get(bucketKey);
    const prevCount =
      existing && existing.lockUntil > 0 && existing.lockUntil <= now
        ? 0
        : (existing?.count ?? 0);
    const nextCount = prevCount + 1;
    // Hapus lalu set ulang agar entri yang baru aktif berpindah ke ekor Map (LRU).
    this.loginAttempts.delete(bucketKey);
    this.loginAttempts.set(bucketKey, {
      count: nextCount,
      lockUntil: nextCount >= maxAttempts ? now + LOCK_DURATION_MS : 0,
      lastAttemptAt: now,
    });
  }

  private evictOldestUnlockedAttempt(now: number): boolean {
    for (const [key, rec] of this.loginAttempts.entries()) {
      if (rec.lockUntil <= now) {
        this.loginAttempts.delete(key);
        return true;
      }
    }
    return false;
  }

  private evictEarliestExpiringAttempt(): void {
    let earliestKey: string | null = null;
    let earliestLockUntil = Number.POSITIVE_INFINITY;
    for (const [key, rec] of this.loginAttempts.entries()) {
      if (rec.lockUntil < earliestLockUntil) {
        earliestLockUntil = rec.lockUntil;
        earliestKey = key;
      }
    }
    if (earliestKey !== null) {
      this.loginAttempts.delete(earliestKey);
    }
  }

  private pruneStaleAttempts(now: number): void {
    for (const [k, rec] of this.loginAttempts.entries()) {
      const lockExpired = rec.lockUntil > 0 && rec.lockUntil <= now;
      const idleExpired =
        rec.lockUntil <= now && now - rec.lastAttemptAt > ATTEMPT_IDLE_TTL_MS;
      if (lockExpired || idleExpired) {
        this.loginAttempts.delete(k);
      }
    }

    // Prioritaskan penggusuran entri yang tidak sedang terkunci agar lockout aktif
    // tidak dapat didorong keluar dengan membanjiri identifier acak.
    while (this.loginAttempts.size >= MAX_ATTEMPT_CACHE_SIZE) {
      if (!this.evictOldestUnlockedAttempt(now)) {
        break;
      }
    }

    while (this.loginAttempts.size >= HARD_MAX_ATTEMPT_CACHE_SIZE) {
      this.evictEarliestExpiringAttempt();
    }
  }

  async login(
    identifier: string,
    password: string,
    clientIp = 'unknown',
  ): Promise<{
    message: string;
    token: string;
    user: PegawaiEntity;
  }> {
    const cleanId = identifier.trim();
    const cleanPassword = password.trim();
    if (!cleanId || !cleanPassword) {
      throw new UnauthorizedException('Username/NIP dan password wajib diisi.');
    }

    const ipKey = (clientIp || 'unknown').trim().toLowerCase() || 'unknown';
    const ipBucketKey = `ip:${ipKey}`;
    const accountBucketKey = `acct:${ipKey}:${cleanId.toLowerCase()}`;
    const now = Date.now();
    this.checkAttemptLock(ipBucketKey, now);
    this.checkAttemptLock(accountBucketKey, now);

    const pegawai = await this.prisma.pegawai.verifyCredentials(
      cleanId,
      cleanPassword,
    );
    if (!pegawai) {
      this.pruneStaleAttempts(now);
      this.recordFailedAttempt(accountBucketKey, MAX_LOGIN_ATTEMPTS, now);
      this.recordFailedAttempt(ipBucketKey, MAX_IP_LOGIN_ATTEMPTS, now);
      throw new UnauthorizedException(
        'Username/NIP atau password tidak sesuai.',
      );
    }

    const normalizedRole = String(pegawai.role || '').trim().toUpperCase();
    if (normalizedRole !== 'ADMIN' && normalizedRole !== 'SUPER_ADMIN') {
      throw new UnauthorizedException(
        'Hanya akun Admin dan Super Admin yang dapat masuk ke sistem.',
      );
    }

    this.loginAttempts.delete(accountBucketKey);

    const token = signJwt({
      sub: pegawai.id,
      role: pegawai.role,
      unitKerja: pegawai.unitKerja,
      nama: pegawai.nama,
    });

    return {
      message: 'Login berhasil',
      token,
      user: pegawai,
    };
  }

  async changeCredentials(
    userId: string,
    data: { username?: string; currentPassword?: string; newPassword?: string },
  ): Promise<{ success: boolean; message: string; user: PegawaiEntity }> {
    const trimmedUsername = (data.username || '').trim();
    const currentPassword = data.currentPassword || '';
    const newPassword = (data.newPassword || '').trim();

    if (!trimmedUsername) {
      throw new BadRequestException('Username wajib diisi.');
    }
    if (!currentPassword) {
      throw new BadRequestException('Password lama wajib diisi.');
    }
    if (newPassword.length < 6) {
      throw new BadRequestException('Password baru minimal 6 karakter.');
    }

    const isOldValid = await this.prisma.pegawai.verifyPasswordById(
      userId,
      currentPassword,
    );
    if (!isOldValid) {
      throw new UnauthorizedException('Password lama tidak sesuai.');
    }

    const updated = await this.prisma.pegawai.update({
      where: { id: userId },
      data: {
        username: trimmedUsername,
        password: newPassword,
      },
    });

    return {
      success: true,
      message: 'Username dan password berhasil diperbarui.',
      user: updated,
    };
  }
}
