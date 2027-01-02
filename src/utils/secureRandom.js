/**
 * Cryptographically strong random helpers for Ticket IDs, Handover PINs, and VIP Pass Codes.
 * Uses Web Crypto API (`crypto.randomUUID` / `crypto.getRandomValues`) with zero `Math.random()` usage.
 */

function getCryptoApi() {
  if (typeof globalThis !== 'undefined' && globalThis.crypto) {
    return globalThis.crypto;
  }
  throw new Error('Web Crypto API is unavailable in this environment.');
}

/**
 * Generate a 128-bit lowercase hex string using Web Crypto.
 */
function generate128BitHex() {
  const cryptoApi = getCryptoApi();
  if (typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID().replace(/-/g, '');
  }
  const bytes = new Uint8Array(16);
  cryptoApi.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Generate a uniform random integer in [min, max] (inclusive) using rejection sampling.
 */
export function generateSecureInt(min, max) {
  const low = Math.ceil(min);
  const high = Math.floor(max);
  if (!Number.isInteger(low) || !Number.isInteger(high) || high < low) {
    throw new Error('Invalid integer bounds for secure random generation.');
  }
  const range = high - low + 1;
  if (range === 1) return low;

  const cryptoApi = getCryptoApi();
  const maxUint32 = 0xffffffff;
  const limit = maxUint32 - ((maxUint32 + 1) % range);
  const buf = new Uint32Array(1);

  let value;
  do {
    cryptoApi.getRandomValues(buf);
    value = buf[0];
  } while (value > limit);

  return low + (value % range);
}

/**
 * Generate a 128-bit cryptographic Ticket ID compatible with RTDB & Storage rules:
 *   tk_<base36_timestamp>_<32_hex_chars>
 */
export function generateSecureTicketId() {
  return `tk_${Date.now().toString(36)}_${generate128BitHex()}`;
}

/**
 * Generate a cryptographically random 4-digit code string ("1000"–"9999").
 */
export function generateFourDigitCode() {
  return String(generateSecureInt(1000, 9999));
}

/**
 * Generate a cryptographically random VIP / Express Pass code ("VIP-1000"–"VIP-9999").
 */
export function generateVipCode() {
  return `VIP-${generateFourDigitCode()}`;
}
