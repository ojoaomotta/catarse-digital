export type PhotoCategory = "original" | "edited";

export interface PhotoItem {
  id: string;
  url: string;
  thumbUrl?: string;
  previewUrl?: string;
  title: string;
  category: PhotoCategory;
}

export function isPhotoOptimized(photo: PhotoItem): boolean {
  return Boolean(photo.thumbUrl && photo.previewUrl);
}

export function normalizePhotoCategory(value: unknown): PhotoCategory {
  return value === "edited" ? "edited" : "original";
}

export function normalizePhotoAlbum(rawAlbum: unknown): PhotoItem[] {
  let parsed = rawAlbum;

  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return [];
    }
  }

  if (!Array.isArray(parsed)) {
    return [];
  }

  const normalized: PhotoItem[] = [];

  for (let idx = 0; idx < parsed.length; idx++) {
    const item = parsed[idx];
    if (typeof item === "string") {
      const url = item.trim();
      if (!url) continue;
      normalized.push({
        id: `photo-${idx}`,
        url,
        title: `Foto ${idx + 1}`,
        category: "original",
      });
    } else if (item && typeof item === "object") {
      const record = item as Record<string, unknown>;
      const url = typeof record.url === "string" ? record.url.trim() : "";
      if (!url) continue;

      const id =
        typeof record.id === "string" && record.id.trim()
          ? record.id.trim()
          : `photo-${idx}`;
      const title =
        typeof record.title === "string" && record.title.trim()
          ? record.title.trim()
          : `Foto ${idx + 1}`;
      const category = normalizePhotoCategory(record.category);
      const thumbUrl =
        typeof record.thumbUrl === "string" && record.thumbUrl.trim()
          ? record.thumbUrl.trim()
          : undefined;
      const previewUrl =
        typeof record.previewUrl === "string" && record.previewUrl.trim()
          ? record.previewUrl.trim()
          : undefined;

      const normalizedItem: PhotoItem = { id, url, title, category };
      if (thumbUrl) normalizedItem.thumbUrl = thumbUrl;
      if (previewUrl) normalizedItem.previewUrl = previewUrl;

      normalized.push(normalizedItem);
    }
  }

  return normalized;
}

export function getPhotoAlbumStats(album: PhotoItem[]): {
  originals: number;
  edited: number;
  total: number;
} {
  let originals = 0;
  let edited = 0;

  for (const photo of album) {
    if (photo.category === "edited") {
      edited++;
    } else {
      originals++;
    }
  }

  return {
    originals,
    edited,
    total: originals + edited,
  };
}
