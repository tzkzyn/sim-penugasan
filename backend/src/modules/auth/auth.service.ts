import { randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { type PegawaiEntity, PrismaService } from '../../prisma.service';
import {
  getPasswordPolicyError,
  redactAuditIdentifier,
  signJwt,
} from './crypto.util';

const MAX_LOGIN_ATTEMPTS = 3;
const MAX_IP_LOGIN_ATTEMPTS = 15;
const LOCK_DURATION_MS = 30_000;
const ATTEMPT_IDLE_TTL_MS = 5 * 60_000;
const MAX_ATTEMPT_CACHE_SIZE = 500;
const HARD_MAX_ATTEMPT_CACHE_SIZE = MAX_ATTEMPT_CACHE_SIZE * 4;
const MAX_IDENTIFIER_LENGTH = 100;
const MAX_USERNAME_LENGTH = 50;
const MAX_PASSWORD_LENGTH = 128;
const CAPTCHA_CHARSET =
  '23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz';
const CAPTCHA_LENGTH = 5;
const CAPTCHA_TTL_MS = 2 * 60_000;
const MAX_CAPTCHA_CACHE_SIZE = 500;

interface LoginAttemptRecord {
  count: number;
  lockUntil: number;
  lastAttemptAt: number;
}

interface CaptchaChallenge {
  answer: string;
  expiresAt: number;
}

export interface CaptchaPayload {
  id: string;
  image: string;
  expiresIn: number;
}

@Injectable()
export class AuthService {
  private readonly loginAttempts = new Map<string, LoginAttemptRecord>();
  private readonly captchaChallenges = new Map<string, CaptchaChallenge>();

  constructor(private readonly prisma: PrismaService) {}

  private pruneCaptchaChallenges(now: number): void {
    for (const [id, challenge] of this.captchaChallenges.entries()) {
      if (challenge.expiresAt <= now) {
        this.captchaChallenges.delete(id);
      }
    }
    while (this.captchaChallenges.size >= MAX_CAPTCHA_CACHE_SIZE) {
      const oldestId = this.captchaChallenges.keys().next().value;
      if (typeof oldestId !== 'string') break;
      this.captchaChallenges.delete(oldestId);
    }
  }

  private buildCaptchaSvg(answer: string): string {
    const noiseLines = Array.from({ length: 5 }, () => {
      const x1 = randomInt(0, 180);
      const y1 = randomInt(0, 48);
      const x2 = randomInt(0, 180);
      const y2 = randomInt(0, 48);
      const color = ['#cbd5e1', '#94a3b8', '#60a5fa', '#64748b'][
        randomInt(0, 4)
      ];
      return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${randomInt(1, 3)}" />`;
    }).join('');
    const noiseDots = Array.from({ length: 24 }, () => {
      const cx = randomInt(0, 180);
      const cy = randomInt(0, 48);
      return `<circle cx="${cx}" cy="${cy}" r="${randomInt(1, 2)}" fill="#475569" opacity="0.25" />`;
    }).join('');
    const colors = ['#1e40af', '#1d4ed8', '#0f766e', '#0369a1', '#334155'];
    const characters = answer
      .split('')
      .map((character, index) => {
        const x = 18 + index * 31;
        const y = 30 + randomInt(-2, 3);
        const angle = randomInt(-14, 15);
        return `<text x="${x}" y="${y}" transform="rotate(${angle} ${x} ${y})" fill="${colors[index % colors.length]}" font-family="sans-serif" font-size="24" font-weight="700">${character}</text>`;
      })
      .join('');

    return `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="48" viewBox="0 0 180 48"><rect width="180" height="48" fill="#eef2f7" />${noiseLines}${noiseDots}${characters}</svg>`;
  }

  createCaptcha(): CaptchaPayload {
    const now = Date.now();
    this.pruneCaptchaChallenges(now);
    const answer = Array.from(
      { length: CAPTCHA_LENGTH },
      () => CAPTCHA_CHARSET[randomInt(0, CAPTCHA_CHARSET.length)],
    ).join('');
    const id = randomUUID();
    this.captchaChallenges.set(id, {
      answer: answer.toLowerCase(),
      expiresAt: now + CAPTCHA_TTL_MS,
    });
    const svg = this.buildCaptchaSvg(answer);
    return {
      id,
      image: `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`,
      expiresIn: Math.floor(CAPTCHA_TTL_MS / 1000),
    };
  }

  verifyCaptcha(id?: string, answer?: string): boolean {
    const cleanId = typeof id === 'string' ? id.trim() : '';
    if (!cleanId) return false;
    const challenge = this.captchaChallenges.get(cleanId);
    if (!challenge) return false;
    this.captchaChallenges.delete(cleanId);
    if (challenge.expiresAt <= Date.now()) return false;
    const cleanAnswer =
      typeof answer === 'string' ? answer.trim().toLowerCase() : '';
    if (!cleanAnswer) return false;
    const expected = Buffer.from(challenge.answer);
    const actual = Buffer.from(cleanAnswer);
    return (
      expected.length === actual.length && timingSafeEqual(expected, actual)
    );
  }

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
    const cleanId =
      typeof identifier === 'string' ? identifier.trim() : '';
    const cleanPassword =
      typeof password === 'string' ? password.trim() : '';
    if (!cleanId || !cleanPassword) {
      throw new UnauthorizedException('Username/NIP dan password wajib diisi.');
    }
    if (
      cleanId.length > MAX_IDENTIFIER_LENGTH ||
      cleanPassword.length > MAX_PASSWORD_LENGTH
    ) {
      throw new UnauthorizedException('Username/NIP atau password tidak sesuai.');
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
      void this.prisma.auditLog?.record({
        action: 'LOGIN_FAILED',
        targetType: 'AUTH',
        targetId: redactAuditIdentifier(cleanId),
        detail: 'Percobaan login gagal (username/NIP atau password salah).',
        ipAddress: ipKey,
      });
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
      nama: pegawai.nama,
      tokenVersion: pegawai.tokenVersion ?? 1,
    });

    void this.prisma.auditLog?.record({
      actorId: pegawai.id,
      actorNama: pegawai.nama,
      actorRole: pegawai.role,
      action: 'LOGIN_SUCCESS',
      targetType: 'AUTH',
      targetId: pegawai.id,
      detail: 'Login berhasil.',
      ipAddress: ipKey,
    });

    return {
      message: 'Login berhasil',
      token,
      user: pegawai,
    };
  }

  async getSessionUser(userId: string): Promise<PegawaiEntity> {
    if (typeof userId !== 'string' || !userId.trim()) {
      throw new UnauthorizedException('Sesi tidak valid.');
    }
    const found = await this.prisma.pegawai.findUnique({
      where: { id: userId.trim() },
    });
    if (!found) {
      throw new UnauthorizedException('Sesi tidak valid.');
    }
    const role = String(found.role || '').trim().toUpperCase();
    if (role !== 'ADMIN' && role !== 'SUPER_ADMIN') {
      throw new UnauthorizedException(
        'Akses login akun ini telah dicabut. Silakan hubungi Super Admin.',
      );
    }
    return found;
  }

  async changeCredentials(
    userId: string,
    data: { username?: string; currentPassword?: string; newPassword?: string },
  ): Promise<{
    success: boolean;
    message: string;
    token: string;
    user: PegawaiEntity;
  }> {
    const trimmedUsername =
      typeof data.username === 'string' ? data.username.trim() : '';
    const currentPassword =
      typeof data.currentPassword === 'string' ? data.currentPassword : '';
    const newPassword =
      typeof data.newPassword === 'string' ? data.newPassword.trim() : '';

    if (!trimmedUsername) {
      throw new BadRequestException('Username wajib diisi.');
    }
    if (trimmedUsername.length > MAX_USERNAME_LENGTH) {
      throw new BadRequestException(
        `Username maksimal ${MAX_USERNAME_LENGTH} karakter.`,
      );
    }
    if (!currentPassword) {
      throw new BadRequestException('Password lama wajib diisi.');
    }
    if (currentPassword.length > MAX_PASSWORD_LENGTH) {
      throw new BadRequestException(
        `Password lama maksimal ${MAX_PASSWORD_LENGTH} karakter.`,
      );
    }
    const pwdError = getPasswordPolicyError(newPassword);
    if (pwdError) {
      throw new BadRequestException(pwdError);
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

    const token = signJwt({
      sub: updated.id,
      role: updated.role,
      nama: updated.nama,
      tokenVersion: updated.tokenVersion ?? 1,
    });

    void this.prisma.auditLog?.record({
      actorId: updated.id,
      actorNama: updated.nama,
      actorRole: updated.role,
      action: 'CHANGE_CREDENTIALS',
      targetType: 'PEGAWAI',
      targetId: updated.id,
      detail: `Kredensial akun diperbarui (username: ${updated.username || '-'}).`,
    });

    return {
      success: true,
      message: 'Username dan password berhasil diperbarui.',
      token,
      user: updated,
    };
  }

  async revokeSession(userId: string): Promise<void> {
    if (!userId || !this.prisma.pegawai?.findUnique) return;
    const existing = await this.prisma.pegawai.findUnique({
      where: { id: userId },
    });
    if (!existing) return;
    await this.prisma.pegawai.update({
      where: { id: userId },
      data: {
        tokenVersion: (existing.tokenVersion ?? 1) + 1,
      },
    });
    void this.prisma.auditLog?.record({
      actorId: existing.id,
      actorNama: existing.nama,
      actorRole: existing.role,
      action: 'LOGOUT',
      targetType: 'AUTH',
      targetId: existing.id,
      detail: 'Logout dan revokasi sesi token.',
    });
  }
}
