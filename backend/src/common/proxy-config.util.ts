const TRUTHY_PROXY_VALUES = new Set(['true', 'yes', 'on']);
const FALSY_PROXY_VALUES = new Set(['', 'false', '0', 'no', 'off']);
const MAX_TRUST_PROXY_HOPS = 10;

/**
 * Mengurai nilai variabel lingkungan TRUST_PROXY menjadi jumlah hop reverse proxy
 * yang dipercaya Express (`1..10`) atau `false` agar koneksi langsung tidak
 * mempercayai header `X-Forwarded-For` yang dapat dipalsukan.
 */
export const resolveTrustProxySetting = (rawValue?: string): number | false => {
  if (typeof rawValue !== 'string') {
    return false;
  }

  const normalized = rawValue.trim().toLowerCase();
  if (FALSY_PROXY_VALUES.has(normalized)) {
    return false;
  }

  if (TRUTHY_PROXY_VALUES.has(normalized)) {
    return 1;
  }

  if (/^\d+$/.test(normalized)) {
    const hops = Number.parseInt(normalized, 10);
    if (
      Number.isSafeInteger(hops) &&
      hops >= 1 &&
      hops <= MAX_TRUST_PROXY_HOPS
    ) {
      return hops;
    }
  }

  return false;
};
