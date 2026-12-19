const ALLOWED_IMAGE_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const DEFAULT_MAX_BYTES = 8 * 1024 * 1024; // 8 MB

export type ImageValidationResult =
  | { ok: true; ext: string; contentType: string; size: number }
  | { ok: false; error: string };

/**
 * Validates an uploaded image file against a strict MIME allowlist and byte limit.
 * Intentionally excludes SVG to prevent stored XSS in public storage buckets.
 */
export function validateImageUpload(
  file: File | null | undefined,
  options?: { maxBytes?: number; label?: string }
): ImageValidationResult {
  const label = options?.label || 'Image';
  const maxBytes = options?.maxBytes ?? DEFAULT_MAX_BYTES;

  if (!file || typeof file.arrayBuffer !== 'function' || file.size <= 0) {
    return { ok: false, error: `${label} file is missing or empty.` };
  }

  if (file.size > maxBytes) {
    const maxMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
    return { ok: false, error: `${label} exceeds the maximum allowed size of ${maxMb} MB.` };
  }

  const normalizedMime = String(file.type || '').trim().toLowerCase();
  const safeExt = ALLOWED_IMAGE_MIME_TO_EXT[normalizedMime];
  if (!safeExt) {
    return {
      ok: false,
      error: `${label} must be a JPG, PNG, or WebP image (received "${normalizedMime || 'unknown'}").`,
    };
  }

  return {
    ok: true,
    ext: safeExt,
    contentType: normalizedMime === 'image/jpg' ? 'image/jpeg' : normalizedMime,
    size: file.size,
  };
}
