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
