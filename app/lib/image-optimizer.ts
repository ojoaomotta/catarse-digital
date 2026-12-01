export interface EncodedVariant {
  blob: Blob;
  ext: "webp" | "jpg";
  contentType: string;
  width: number;
  height: number;
}

export interface OptimizedImageVariants {
  thumb: EncodedVariant;
  preview: EncodedVariant;
}

interface DecodedImage {
  drawable: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}

async function decodeImageSource(source: Blob): Promise<DecodedImage> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(source);
      return {
        drawable: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => {
          bitmap.close();
        },
      };
    } catch {
      // Fallback to HTMLImageElement below for formats createImageBitmap cannot decode
    }
  }

  const objectUrl = URL.createObjectURL(source);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new window.Image();
      element.onload = () => resolve(element);
      element.onerror = () =>
        reject(new Error("Não foi possível decodificar a imagem no navegador."));
      element.src = objectUrl;
    });

    return {
      drawable: img,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      cleanup: () => {
        URL.revokeObjectURL(objectUrl);
      },
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

function encodeCanvasBlob(
  canvas: HTMLCanvasElement,
  mimeType: "image/webp" | "image/jpeg",
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

async function renderVariant(
  drawable: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
  maxEdge: number,
  webpQuality: number,
  jpegQuality: number
): Promise<EncodedVariant> {
  const longestSide = Math.max(srcWidth, srcHeight, 1);
  const scale = Math.min(1, maxEdge / longestSide);
  const width = Math.max(1, Math.round(srcWidth * scale));
  const height = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  try {
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Contexto 2D indisponível para otimização da imagem.");
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(drawable, 0, 0, width, height);

    const webpBlob = await encodeCanvasBlob(canvas, "image/webp", webpQuality);
    if (webpBlob && webpBlob.type === "image/webp") {
      return {
        blob: webpBlob,
        ext: "webp",
        contentType: "image/webp",
        width,
        height,
      };
    }

    const jpegBlob = await encodeCanvasBlob(canvas, "image/jpeg", jpegQuality);
    if (!jpegBlob) {
      throw new Error("Falha ao codificar imagem otimizada.");
    }

    return {
      blob: jpegBlob,
      ext: "jpg",
      contentType: "image/jpeg",
      width,
      height,
    };
  } finally {
    // Release GPU/RAM backing store immediately after encoding each variant
    canvas.width = 0;
    canvas.height = 0;
  }
}

/**
 * Generates lightweight WebP thumbnail and fullscreen preview variants client-side
 * while leaving the original full-resolution master file untouched.
 */
export async function generateOptimizedVariants(
  source: Blob
): Promise<OptimizedImageVariants> {
  const decoded = await decodeImageSource(source);

  try {
    const thumb = await renderVariant(
      decoded.drawable,
      decoded.width,
      decoded.height,
      720,
      0.8,
      0.82
    );
    const preview = await renderVariant(
      decoded.drawable,
      decoded.width,
      decoded.height,
      2048,
      0.86,
      0.88
    );

    return { thumb, preview };
  } finally {
    decoded.cleanup();
  }
}
