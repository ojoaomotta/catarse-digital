export type PhotoCategory = "original" | "edited";

export interface PhotoItem {
  id: string;
  url: string;
  title: string;
  category: PhotoCategory;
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

      normalized.push({ id, url, title, category });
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
