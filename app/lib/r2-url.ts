export const R2_PRIVATE_HOST =
  "35f9607dbb5f585e7fa898594cb99500.r2.cloudflarestorage.com";
export const R2_BUCKET_NAME = "catarse-cinema";
export const R2_PUBLIC_ORIGIN =
  "https://pub-88104963f5264ab9ba65e2c74d871649.r2.dev";

export function isPrivateR2Url(rawUrl: string): boolean {
  if (!rawUrl) return false;
  return rawUrl.toLowerCase().includes(R2_PRIVATE_HOST);
}

/**
 * Converts Cyberduck / S3 private Cloudflare R2 URLs to the public R2.dev CDN URL.
 */
export function normalizeR2PublicUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return "";

  try {
    const parsed = new URL(trimmed);
    if (parsed.hostname.toLowerCase() === R2_PRIVATE_HOST) {
      const bucketPrefix = `/${R2_BUCKET_NAME}`;
      let cleanedPath = parsed.pathname;

      if (cleanedPath.toLowerCase().startsWith(`${bucketPrefix}/`)) {
        cleanedPath = cleanedPath.slice(bucketPrefix.length);
      } else if (cleanedPath.toLowerCase() === bucketPrefix) {
        cleanedPath = "/";
      }

      return `${R2_PUBLIC_ORIGIN}${cleanedPath}${parsed.search}${parsed.hash}`;
    }
    return trimmed;
  } catch {
    const bucketRegex = new RegExp(
      `^https?:\\/\\/${R2_PRIVATE_HOST.replace(/\./g, "\\.")}(?:\\/${R2_BUCKET_NAME})?`,
      "i"
    );
    if (bucketRegex.test(trimmed)) {
      return trimmed.replace(bucketRegex, R2_PUBLIC_ORIGIN);
    }
    return trimmed;
  }
}
