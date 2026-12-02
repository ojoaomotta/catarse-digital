import { normalizeR2PublicUrl } from "@/app/lib/r2-url";

const ALLOWED_EXACT_DOWNLOAD_HOSTS = new Set([
    "ltvqklvtoufhracpwmor.supabase.co",
    "vz-7cffe64a-76f.b-cdn.net",
]);

/**
 * Validates that a normalized URL points to an authorized Catarse media origin
 * over HTTPS so `/api/download` cannot be abused as an open proxy.
 */
export function isDownloadProxyAllowed(rawUrl: string): boolean {
    const normalized = normalizeR2PublicUrl(rawUrl);
    if (!normalized) return false;

    try {
        const parsed = new URL(normalized);
        if (parsed.protocol !== "https:") return false;

        const host = parsed.hostname.toLowerCase();
        return (
            ALLOWED_EXACT_DOWNLOAD_HOSTS.has(host) ||
            host.endsWith(".r2.dev")
        );
    } catch {
        return false;
    }
}

/**
 * Strips path separators, control characters, quotes, and Windows-illegal filename
 * characters while preserving spaces, dots, dashes, and accents cleanly.
 */
export function sanitizeDownloadFilename(
    rawName: string,
    fallback = "catarse-arquivo.mp4"
): string {
    const trimmed = rawName.trim();
    const cleaned = trimmed
        .replace(/[\u0000-\u001F\u007F]/g, "")
        .replace(/[\\/:*?"<>|]/g, " ")
        .replace(/\.\.+/g, ".")
        .replace(/\s+/g, " ")
        .replace(/^[\s.]+|[\s.]+$/g, "");

    if (!cleaned) return fallback;

    if (cleaned.length <= 180) return cleaned;

    const lastDot = cleaned.lastIndexOf(".");
    if (lastDot > 0 && cleaned.length - lastDot <= 10) {
        const ext = cleaned.slice(lastDot);
        const base = cleaned.slice(0, 180 - ext.length).trimEnd();
        return `${base}${ext}`;
    }

    return cleaned.slice(0, 180).trimEnd() || fallback;
}

/**
 * Infers a clean download filename from the target URL or preferred title.
 */
export function inferDownloadFilename(
    rawUrl: string,
    preferredTitle?: string,
    defaultExt = "mp4"
): string {
    const cleanExt = defaultExt.replace(/^\.+/, "").trim() || "mp4";
    const normalized = normalizeR2PublicUrl(rawUrl);
    const titleFallback = preferredTitle?.trim()
        ? sanitizeDownloadFilename(`${preferredTitle}.${cleanExt}`, `catarse-arquivo.${cleanExt}`)
        : `catarse-arquivo.${cleanExt}`;

    if (!normalized) return titleFallback;

    try {
        const parsed = new URL(normalized);
        const rawSegment = parsed.pathname.split("/").filter(Boolean).pop() || "";
        let decodedSegment = rawSegment;
        try {
            decodedSegment = decodeURIComponent(rawSegment);
        } catch {
            decodedSegment = rawSegment;
        }

        const sanitizedSegment = sanitizeDownloadFilename(decodedSegment, "");
        if (sanitizedSegment) {
            if (/\.[a-z0-9]{2,5}$/i.test(sanitizedSegment)) {
                return sanitizedSegment;
            }
            return sanitizeDownloadFilename(
                `${sanitizedSegment}.${cleanExt}`,
                titleFallback
            );
        }
    } catch {
        // Ignore invalid URL and fall back to preferredTitle
    }

    return titleFallback;
}

export interface DownloadLinkInfo {
    href: string;
    isExternal: boolean;
    filename: string;
}

/**
 * Builds a same-origin streaming download URL via `/api/download` for allowlisted
 * media hosts, or returns the direct external link when hosted elsewhere.
 */
export function buildDownloadHref(
    rawUrl: string,
    preferredTitle?: string,
    defaultExt = "mp4"
): DownloadLinkInfo {
    const normalized = normalizeR2PublicUrl(rawUrl);
    const filename = inferDownloadFilename(normalized, preferredTitle, defaultExt);

    if (!normalized || normalized === "#") {
        return { href: "#", isExternal: false, filename };
    }

    if (isDownloadProxyAllowed(normalized)) {
        const params = new URLSearchParams({
            url: normalized,
            filename,
        });
        return {
            href: `/api/download?${params.toString()}`,
            isExternal: false,
            filename,
        };
    }

    return {
        href: normalized,
        isExternal: true,
        filename,
    };
}
