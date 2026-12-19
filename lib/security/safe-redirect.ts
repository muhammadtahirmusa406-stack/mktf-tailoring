import crypto from 'crypto';

/**
 * Validates a redirect target so only relative in-app paths are allowed,
 * blocking open redirects like "//evil.com" or "https://evil.com".
 */
export function getSafeRedirectPath(rawNext: string | null | undefined, fallback = '/'): string {
  if (!rawNext || typeof rawNext !== 'string') {
    return fallback;
  }

  const trimmed = rawNext.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return fallback;
  }

  return trimmed;
}

/**
 * Returns a trusted site origin for server-generated callback URLs.
 * Never trusts raw attacker-controlled Origin headers directly.
 */
export function getSafeOrigin(requestUrl: string): string {
  const configured = (process.env.NEXT_PUBLIC_SITE_URL || '').trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // Fall through to request URL origin
    }
  }

  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL.replace(/^https?:\/\//, '')}`;
  }

  try {
    return new URL(requestUrl).origin;
  } catch {
    return 'http://localhost:3000';
  }
}

/**
 * Constant-time string comparison for secrets, access keys, PINs, and tokens.
 */
export function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Escapes LIKE/ILIKE wildcard characters before passing user input to PostgREST.
 */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (match) => `\\${match}`);
}
