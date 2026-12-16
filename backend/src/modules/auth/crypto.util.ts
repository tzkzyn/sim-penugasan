import {
  createHash,
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from 'node:crypto';

const HASH_PREFIX = 'scrypt';
const DEFAULT_TOKEN_TTL_SECONDS = 8 * 60 * 60; // 8 jam
const MIN_JWT_SECRET_LENGTH = 32;
const DEV_FALLBACK_SECRET = 'sim-penugasan-dev-secret-key';

const getJwtSecret = (): string => {
  const configured = process.env.JWT_SECRET?.trim();
  if (configured) {
    if (
      process.env.NODE_ENV === 'production' &&
      configured.length < MIN_JWT_SECRET_LENGTH
    ) {
      throw new Error(
        `JWT_SECRET minimal ${MIN_JWT_SECRET_LENGTH} karakter saat NODE_ENV=production. Buat dengan: openssl rand -hex 32.`,
      );
    }
    return configured;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'JWT_SECRET wajib diisi saat NODE_ENV=production. Isi pada backend/.env (contoh: openssl rand -hex 32).',
    );
  }
  return DEV_FALLBACK_SECRET;
};

export const assertJwtSecretConfigured = (): void => {
  getJwtSecret();
};

export const getPasswordPolicyError = (password: string): string | null => {
  if (password.length < 8) {
    return 'Password minimal 8 karakter.';
  }
  if (password.length > 128) {
    return 'Password maksimal 128 karakter.';
  }
  if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
    return 'Password harus mengandung kombinasi huruf dan angka.';
  }
  if (password.startsWith(`${HASH_PREFIX}:`)) {
    return 'Password tidak valid.';
  }
  return null;
};

export const redactAuditIdentifier = (value: string): string => {
  const normalized = value.trim().toLowerCase();
  if (!normalized) return 'unknown';
  return createHash('sha256').update(normalized).digest('hex').slice(0, 16);
};

export interface AuthTokenPayload {
  sub: string;
  role: string;
  unitKerja?: string;
  nama: string;
  tokenVersion?: number;
  iat: number;
  exp: number;
}

export const hashPassword = (plainPassword: string): string => {
  if (plainPassword.startsWith(`${HASH_PREFIX}:`)) {
    return plainPassword;
  }
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(plainPassword, salt, 64).toString('hex');
  return `${HASH_PREFIX}:${salt}:${derived}`;
};

export const verifyPassword = (
  plainPassword: string,
  storedPassword: string,
): boolean => {
  if (!plainPassword || !storedPassword) return false;
  if (!storedPassword.startsWith(`${HASH_PREFIX}:`)) {
    if (process.env.NODE_ENV === 'production') {
      return false;
    }
    const plainBuf = Buffer.from(plainPassword, 'utf8');
    const storedPlainBuf = Buffer.from(storedPassword, 'utf8');
    if (plainBuf.length !== storedPlainBuf.length) return false;
    return timingSafeEqual(plainBuf, storedPlainBuf);
  }
  const parts = storedPassword.split(':');
  if (parts.length !== 3) return false;
  const [, salt, storedHex] = parts;
  const storedBuf = Buffer.from(storedHex, 'hex');
  const derivedBuf = scryptSync(plainPassword, salt, 64);
  if (storedBuf.length !== derivedBuf.length) return false;
  return timingSafeEqual(storedBuf, derivedBuf);
};

const toBase64Url = (input: string | Buffer): string =>
  Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

const fromBase64Url = (input: string): string => {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLength = (4 - (padded.length % 4)) % 4;
  return Buffer.from(`${padded}${'='.repeat(padLength)}`, 'base64').toString(
    'utf8',
  );
};

export const signJwt = (
  payload: Omit<AuthTokenPayload, 'iat' | 'exp'>,
  ttlSeconds = DEFAULT_TOKEN_TTL_SECONDS,
): string => {
  const nowSec = Math.floor(Date.now() / 1000);
  const fullPayload: AuthTokenPayload = {
    ...payload,
    iat: nowSec,
    exp: nowSec + ttlSeconds,
  };
  const headerB64 = toBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payloadB64 = toBase64Url(JSON.stringify(fullPayload));
  const signature = toBase64Url(
    createHmac('sha256', getJwtSecret())
      .update(`${headerB64}.${payloadB64}`)
      .digest(),
  );
  return `${headerB64}.${payloadB64}.${signature}`;
};

export const verifyJwt = (token: string): AuthTokenPayload | null => {
  const secret = getJwtSecret();
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;
    const expectedSig = toBase64Url(
      createHmac('sha256', secret)
        .update(`${headerB64}.${payloadB64}`)
        .digest(),
    );
    const sigBuf = Buffer.from(sigB64);
    const expectedBuf = Buffer.from(expectedSig);
    if (
      sigBuf.length !== expectedBuf.length ||
      !timingSafeEqual(sigBuf, expectedBuf)
    ) {
      return null;
    }
    const parsed = JSON.parse(
      fromBase64Url(payloadB64),
    ) as Partial<AuthTokenPayload>;
    if (
      !parsed ||
      typeof parsed.sub !== 'string' ||
      !parsed.sub.trim() ||
      typeof parsed.role !== 'string' ||
      !parsed.role.trim() ||
      typeof parsed.exp !== 'number' ||
      parsed.exp < Math.floor(Date.now() / 1000)
    ) {
      return null;
    }
    return parsed as AuthTokenPayload;
  } catch {
    return null;
  }
};
