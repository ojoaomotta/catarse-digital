import { normalizeR2PublicUrl } from "@/app/lib/r2-url";

export type ExtrasCtaMode = "price" | "contact";

export interface ExtraVideoItem {
  title: string;
  thumb: string;
  video_url: string;
  duration: string;
}

export interface ExtrasConfig {
  badge: string;
  title: string;
  description: string;
  ctaEnabled: boolean;
  ctaMode: ExtrasCtaMode;
  ctaText: string;
  ctaPrice: string;
  ctaUrl: string;
}

export interface ExtrasData {
  config: ExtrasConfig;
  items: ExtraVideoItem[];
}

export const DEFAULT_CATARSE_WHATSAPP = "5522997402760";

export const DEFAULT_EXTRAS_CONFIG: ExtrasConfig = {
  badge: "Cenas Deletadas",
  title: "Fragmentos Ocultos",
  description:
    "Momentos espontâneos, risos fora de hora e ângulos alternativos. Cenas que não entraram no corte final por ritmo, mas pertencem à sua história.",
  ctaEnabled: true,
  ctaMode: "price",
  ctaText: "Desbloquear Galeria Completa",
  ctaPrice: "R$ 97,00",
  ctaUrl: "",
};

export function normalizeExtraItem(raw: unknown): ExtraVideoItem | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }

  const record = raw as Record<string, unknown>;
  return {
    title: typeof record.title === "string" ? record.title : "",
    thumb:
      typeof record.thumb === "string" ? normalizeR2PublicUrl(record.thumb) : "",
    video_url:
      typeof record.video_url === "string"
        ? normalizeR2PublicUrl(record.video_url)
        : "",
    duration: typeof record.duration === "string" ? record.duration : "",
  };
}

export function normalizeExtrasData(rawExtras: unknown): ExtrasData {
  let parsed = rawExtras;

  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return { config: { ...DEFAULT_EXTRAS_CONFIG }, items: [] };
    }
  }

  if (Array.isArray(parsed)) {
    const items = parsed
      .map(normalizeExtraItem)
      .filter((item): item is ExtraVideoItem => item !== null);
    return {
      config: { ...DEFAULT_EXTRAS_CONFIG },
      items,
    };
  }

  if (parsed && typeof parsed === "object") {
    const record = parsed as Record<string, unknown>;
    const rawConfig =
      record.config &&
      typeof record.config === "object" &&
      !Array.isArray(record.config)
        ? (record.config as Record<string, unknown>)
        : {};

    const config: ExtrasConfig = {
      badge:
        typeof rawConfig.badge === "string"
          ? rawConfig.badge
          : DEFAULT_EXTRAS_CONFIG.badge,
      title:
        typeof rawConfig.title === "string"
          ? rawConfig.title
          : DEFAULT_EXTRAS_CONFIG.title,
      description:
        typeof rawConfig.description === "string"
          ? rawConfig.description
          : DEFAULT_EXTRAS_CONFIG.description,
      ctaEnabled:
        typeof rawConfig.ctaEnabled === "boolean"
          ? rawConfig.ctaEnabled
          : DEFAULT_EXTRAS_CONFIG.ctaEnabled,
      ctaMode: rawConfig.ctaMode === "contact" ? "contact" : "price",
      ctaText:
        typeof rawConfig.ctaText === "string"
          ? rawConfig.ctaText
          : DEFAULT_EXTRAS_CONFIG.ctaText,
      ctaPrice:
        typeof rawConfig.ctaPrice === "string"
          ? rawConfig.ctaPrice
          : DEFAULT_EXTRAS_CONFIG.ctaPrice,
      ctaUrl:
        typeof rawConfig.ctaUrl === "string"
          ? rawConfig.ctaUrl
          : DEFAULT_EXTRAS_CONFIG.ctaUrl,
    };

    const rawItems = Array.isArray(record.items) ? record.items : [];
    const items = rawItems
      .map(normalizeExtraItem)
      .filter((item): item is ExtraVideoItem => item !== null);

    return { config, items };
  }

  return {
    config: { ...DEFAULT_EXTRAS_CONFIG },
    items: [],
  };
}

export function buildExtrasPayload(
  config: ExtrasConfig,
  items: ExtraVideoItem[]
): ExtrasData {
  return {
    config: {
      badge: config.badge.trim(),
      title: config.title.trim(),
      description: config.description.trim(),
      ctaEnabled: Boolean(config.ctaEnabled),
      ctaMode: config.ctaMode === "contact" ? "contact" : "price",
      ctaText: config.ctaText.trim(),
      ctaPrice: config.ctaPrice.trim(),
      ctaUrl: config.ctaUrl.trim(),
    },
    items: items.map((item) => ({
      title: item.title.trim(),
      duration: item.duration.trim(),
      thumb: normalizeR2PublicUrl(item.thumb),
      video_url: normalizeR2PublicUrl(item.video_url),
    })),
  };
}

export function getExtrasCtaLabel(config: ExtrasConfig): string {
  if (config.ctaMode === "contact") {
    return config.ctaText.trim() || "Entrar em Contato";
  }

  const baseText = config.ctaText.trim() || "Desbloquear Galeria Completa";
  const price = config.ctaPrice.trim();
  return price ? `${baseText} • ${price}` : baseText;
}

export function buildExtrasCtaHref(
  config: ExtrasConfig,
  projectName?: string
): string {
  const customUrl = config.ctaUrl.trim();
  if (/^https?:\/\//i.test(customUrl)) {
    return customUrl;
  }

  const digits = customUrl.replace(/\D/g, "");
  const phone = digits.length >= 10 ? digits : DEFAULT_CATARSE_WHATSAPP;
  const projectLabel = projectName?.trim() || "Catarse";
  const message =
    config.ctaMode === "contact"
      ? `Olá! Gostaria de falar sobre o conteúdo extra do projeto ${projectLabel}.`
      : `Olá! Gostaria de desbloquear o conteúdo extra do projeto ${projectLabel}.`;

  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}

export function isDirectVideoUrl(url: string): boolean {
  const normalized = url.trim().toLowerCase();
  if (!normalized) return false;

  if (
    normalized.includes("youtube.com") ||
    normalized.includes("youtu.be") ||
    normalized.includes("vimeo.com")
  ) {
    return false;
  }

  return (
    /\.(mp4|mov|webm|m4v|ogg)(\?|#|$)/i.test(normalized) ||
    normalized.includes(".r2.dev") ||
    normalized.includes("supabase.co/storage")
  );
}
