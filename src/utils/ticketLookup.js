import { BRAND_CONFIG } from '../config/brandConfig';

/**
 * Resolve the canonical public base domain for shareable Tapbring ticket links.
 * Native Capacitor shells always share https://tapbring.com instead of localhost/capacitor://.
 */
export function resolvePublicBaseDomain(explicitBaseDomain) {
  if (typeof explicitBaseDomain === 'string' && /^https?:\/\//i.test(explicitBaseDomain.trim())) {
    return explicitBaseDomain.trim().replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined') {
    const isNative = Boolean(window.Capacitor?.isNativePlatform?.());
    if (!isNative && /^https?:\/\//i.test(window.location.origin || '')) {
      return window.location.origin.replace(/\/+$/, '');
    }
  }
  return BRAND_CONFIG.domain.replace(/\/+$/, '');
}

/**
 * Build a shareable magic link for a live valet ticket:
 *   https://tapbring.com/?ticket=<ticketId>
 */
export function buildTicketShareUrl(ticketId, baseDomain) {
  const cleanId = extractTicketInput(ticketId);
  if (!cleanId) return '';
  const origin = resolvePublicBaseDomain(baseDomain);
  return `${origin}/?ticket=${encodeURIComponent(cleanId)}`;
}

/**
 * Safely extract a ticket key from a raw ticket ID, query string, or full share URL.
 */
export function extractTicketInput(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';

  if (trimmed.includes('ticket=')) {
    try {
      const queryPart = trimmed.includes('?') ? trimmed.split('?')[1] : trimmed;
      const hashStripped = queryPart.split('#')[0];
      const extracted = new URLSearchParams(hashStripped).get('ticket');
      if (extracted) return extracted.trim();
    } catch {
      // Fall back to trimmed value
    }
  }

  return trimmed;
}

/**
 * Copy text to clipboard cleanly with an off-screen textarea fallback for WebViews/older browsers.
 * Returns true on success, false if clipboard access was denied.
 */
export async function copyTextSafely(text) {
  const value = String(text ?? '');
  if (!value || typeof window === 'undefined') return false;

  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // Fall through to legacy execCommand fallback
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = value;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return Boolean(ok);
  } catch {
    return false;
  }
}
