"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { PhotoItem } from "@/app/lib/photo-album";

interface AlbumPhotoImageProps {
    photo: PhotoItem;
    variant: "thumb" | "preview";
    alt: string;
    className?: string;
    sizes?: string;
    loadPriority?: "high" | "eager" | "lazy";
    onLoadComplete?: () => void;
}

const OPTIMIZABLE_HOSTS = new Set([
    "ltvqklvtoufhracpwmor.supabase.co",
    "images.unsplash.com",
    "vz-7cffe64a-76f.b-cdn.net",
]);

function isNextImageOptimizable(url: string): boolean {
    try {
        const parsed = new URL(url);
        if (parsed.protocol !== "https:") return false;
        return (
            OPTIMIZABLE_HOSTS.has(parsed.hostname) ||
            parsed.hostname.endsWith(".r2.dev")
        );
    } catch {
        return false;
    }
}

function AlbumPhotoImageInner({
    photo,
    variant,
    alt,
    className = "",
    sizes,
    loadPriority = "lazy",
    onLoadComplete,
}: AlbumPhotoImageProps) {
    const [useRawFallback, setUseRawFallback] = useState(false);
    const [isLoaded, setIsLoaded] = useState(false);
    const hasLoadedRef = useRef(false);
    const onLoadCompleteRef = useRef(onLoadComplete);

    useEffect(() => {
        onLoadCompleteRef.current = onLoadComplete;
    }, [onLoadComplete]);

    const markLoaded = useCallback(() => {
        if (hasLoadedRef.current) return;
        hasLoadedRef.current = true;
        setIsLoaded(true);
        onLoadCompleteRef.current?.();
    }, []);

    const handleImgRef = useCallback(
        (node: HTMLImageElement | null) => {
            if (node && node.complete && node.naturalWidth > 0) {
                markLoaded();
            }
        },
        [markLoaded]
    );

    const preOptimizedSrc =
        variant === "thumb" ? photo.thumbUrl : photo.previewUrl;
    const rawSrc = preOptimizedSrc || photo.url;
    const shouldUseNextImage =
        !preOptimizedSrc &&
        !useRawFallback &&
        isNextImageOptimizable(photo.url);

    // Never pair fetchPriority="high" with loading="lazy"
    const loadingAttr: "eager" | "lazy" =
        loadPriority === "lazy" ? "lazy" : "eager";
    const fetchPriorityAttr: "high" | undefined =
        loadPriority === "high" ? "high" : undefined;

    const fadeClass = `transition-opacity duration-300 ${
        isLoaded ? "opacity-100" : "opacity-0"
    }`;

    if (variant === "preview") {
        return (
            <div className="relative flex items-center justify-center min-w-[260px] min-h-[200px] max-w-full max-h-full">
                {!isLoaded && (
                    <div className="absolute inset-0 rounded-lg bg-zinc-900/90 border border-white/10 animate-pulse flex flex-col items-center justify-center gap-2 px-6 pointer-events-none">
                        <span className="w-5 h-5 rounded-full border-2 border-[#C9A96E]/30 border-t-[#C9A96E] animate-spin" />
                        <span className="text-[10px] uppercase tracking-widest text-white/50 text-center">
                            Carregando foto em alta definição...
                        </span>
                    </div>
                )}

                {shouldUseNextImage ? (
                    <Image
                        src={photo.url}
                        alt={alt}
                        width={1920}
                        height={1280}
                        sizes={sizes || "95vw"}
                        quality={85}
                        loading={loadingAttr}
                        fetchPriority={fetchPriorityAttr}
                        className={`${className} ${fadeClass}`}
                        onLoad={markLoaded}
                        onError={() => setUseRawFallback(true)}
                    />
                ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                        ref={handleImgRef}
                        src={rawSrc}
                        alt={alt}
                        loading={loadingAttr}
                        decoding="async"
                        fetchPriority={fetchPriorityAttr}
                        className={`${className} ${fadeClass}`}
                        onLoad={markLoaded}
                        onError={markLoaded}
                    />
                )}
            </div>
        );
    }

    return (
        <div className="relative w-full h-full">
            {!isLoaded && (
                <div className="absolute inset-0 bg-zinc-900 animate-pulse pointer-events-none" />
            )}

            {shouldUseNextImage ? (
                <Image
                    src={photo.url}
                    alt={alt}
                    fill
                    sizes={
                        sizes ||
                        "(max-width: 640px) 50vw, (max-width: 768px) 33vw, 25vw"
                    }
                    quality={75}
                    loading={loadingAttr}
                    fetchPriority={fetchPriorityAttr}
                    className={`${className} ${fadeClass}`}
                    onLoad={markLoaded}
                    onError={() => setUseRawFallback(true)}
                />
            ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                    ref={handleImgRef}
                    src={rawSrc}
                    alt={alt}
                    loading={loadingAttr}
                    decoding="async"
                    fetchPriority={fetchPriorityAttr}
                    className={`${className} ${fadeClass}`}
                    onLoad={markLoaded}
                    onError={markLoaded}
                />
            )}
        </div>
    );
}

export function AlbumPhotoImage(props: AlbumPhotoImageProps) {
    const { photo, variant } = props;
    const sourceKey = `${variant}:${photo.url}:${photo.thumbUrl ?? ""}:${
        photo.previewUrl ?? ""
    }`;

    return <AlbumPhotoImageInner key={sourceKey} {...props} />;
}
