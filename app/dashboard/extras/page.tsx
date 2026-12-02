"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { createClient } from "@supabase/supabase-js";
import {
    buildExtrasCtaHref,
    DEFAULT_EXTRAS_CONFIG,
    ExtrasConfig,
    ExtraVideoItem,
    getExtrasCtaLabel,
    isDirectVideoUrl,
    normalizeExtrasData,
} from "@/app/lib/extras";
import { buildDownloadHref } from "@/app/lib/download";

const ReactPlayer = dynamic(() => import("react-player"), {
    ssr: false,
}) as React.ComponentType<{
    url: string;
    width: string;
    height: string;
    controls: boolean;
    playing: boolean;
}>;

const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || "https://ltvqklvtoufhracpwmor.supabase.co",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "sb_publishable_uFkOQNB6eZF4FRBemyt7-A_fx9_ENMt"
);

export default function ExtrasPage() {
    const router = useRouter();
    const [clientInfo, setClientInfo] = useState<{
        project_name?: string;
        name?: string;
        extras_unlocked?: boolean;
    } | null>(null);
    const [extras, setExtras] = useState<ExtraVideoItem[]>([]);
    const [extrasConfig, setExtrasConfig] = useState<ExtrasConfig>({
        ...DEFAULT_EXTRAS_CONFIG,
    });
    const [loading, setLoading] = useState(true);

    const [activeVideo, setActiveVideo] = useState<ExtraVideoItem | null>(null);
    const [downloadedVideoUrl, setDownloadedVideoUrl] = useState<string | null>(
        null
    );
    const downloadFeedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
        null
    );

    useEffect(() => {
        return () => {
            if (downloadFeedbackTimerRef.current) {
                clearTimeout(downloadFeedbackTimerRef.current);
            }
        };
    }, []);

    const dialogRef = useRef<HTMLDialogElement | null>(null);
    const videoRef = useRef<HTMLVideoElement | null>(null);

    useEffect(() => {
        const fetchData = async () => {
            const storedUser = localStorage.getItem("catarse_user");
            if (!storedUser) {
                router.replace("/");
                return;
            }
            const parsedUser = JSON.parse(storedUser);

            const { data } = await supabase
                .from("clients")
                .select("extras, extras_unlocked, project_name, name")
                .eq("id", parsedUser.id)
                .single();

            const normalized = normalizeExtrasData(data?.extras);
            setClientInfo(data);
            setExtras(normalized.items);
            setExtrasConfig(normalized.config);
            setLoading(false);
        };
        fetchData();
    }, [router]);

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        if (activeVideo && !dialog.open) {
            dialog.showModal();
        }
    }, [activeVideo]);

    // Fallback para light-dismiss no Safari (onde closedby="any" ainda não tem suporte)
    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;

        let pressedOutside = false;
        const outside = (e: PointerEvent) => {
            const r = dialog.getBoundingClientRect();
            return (
                e.clientX < r.left ||
                e.clientX > r.right ||
                e.clientY < r.top ||
                e.clientY > r.bottom
            );
        };

        const handlePointerDown = (e: PointerEvent) => {
            pressedOutside = outside(e);
        };
        const handlePointerUp = (e: PointerEvent) => {
            if (pressedOutside && outside(e)) {
                dialog.close();
            }
            pressedOutside = false;
        };

        dialog.addEventListener("pointerdown", handlePointerDown);
        dialog.addEventListener("pointerup", handlePointerUp);
        return () => {
            dialog.removeEventListener("pointerdown", handlePointerDown);
            dialog.removeEventListener("pointerup", handlePointerUp);
        };
    }, [loading]);

    const closePlayer = useCallback(() => {
        if (videoRef.current) {
            videoRef.current.pause();
            videoRef.current.currentTime = 0;
        }
        const dialog = dialogRef.current;
        if (dialog?.open) {
            dialog.close();
        } else {
            setActiveVideo(null);
        }
    }, []);

    const handleDialogClose = useCallback(() => {
        const dialog = dialogRef.current;
        if (dialog) {
            dialog.returnValue = "";
        }
        if (videoRef.current) {
            videoRef.current.pause();
            videoRef.current.currentTime = 0;
        }
        setActiveVideo(null);
    }, []);

    const markDownloadStarted = (videoUrl: string) => {
        setDownloadedVideoUrl(videoUrl);
        if (downloadFeedbackTimerRef.current) {
            clearTimeout(downloadFeedbackTimerRef.current);
        }
        downloadFeedbackTimerRef.current = setTimeout(() => {
            setDownloadedVideoUrl((prev) => (prev === videoUrl ? null : prev));
        }, 4000);
    };

    const isUnlocked = Boolean(clientInfo?.extras_unlocked);
    const ctaHref = buildExtrasCtaHref(extrasConfig, clientInfo?.project_name);
    const ctaLabel = getExtrasCtaLabel(extrasConfig);

    const handleCardClick = (item: ExtraVideoItem) => {
        if (isUnlocked) {
            if (item.video_url) {
                setActiveVideo(item);
            }
            return;
        }

        if (extrasConfig.ctaEnabled) {
            window.open(ctaHref, "_blank", "noopener,noreferrer");
        }
    };

    if (loading) return <div className="min-h-screen bg-catarse-moss"></div>;

    const multiGridClass =
        extras.length === 2
            ? "w-full max-w-3xl mx-auto grid grid-cols-1 sm:grid-cols-2 gap-6 md:gap-8 z-10"
            : "w-full max-w-5xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 z-10";

    return (
        <div className="min-h-screen bg-catarse-moss flex flex-col items-center py-12 px-6 relative overflow-hidden">
            <div className="absolute inset-0 pointer-events-none opacity-5 bg-grain mix-blend-overlay"></div>

            {/* HEADER */}
            <div className="w-full max-w-5xl mb-12 z-10 flex justify-between items-center gap-4">
                <Link
                    href="/dashboard"
                    className="flex items-center gap-2 text-white/40 hover:text-catarse-gold transition-colors text-xs uppercase tracking-widest w-fit"
                >
                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        fill="none"
                        viewBox="0 0 24 24"
                        strokeWidth={1.5}
                        stroke="currentColor"
                        className="w-4 h-4"
                    >
                        <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18"
                        />
                    </svg>
                    Voltar
                </Link>
                {extrasConfig.badge && (
                    <span className="text-catarse-gold text-xs uppercase tracking-[0.3em] text-right">
                        {extrasConfig.badge}
                    </span>
                )}
            </div>

            {/* TÍTULO & DESCRIÇÃO EDITÁVEIS */}
            <div className="text-center max-w-2xl mx-auto mb-14 space-y-4 z-10 animate-fade-in">
                <h1 className="font-serif italic text-4xl md:text-5xl text-catarse-cream">
                    {extrasConfig.title || "Fragmentos Ocultos"}
                </h1>
                {extrasConfig.description && (
                    <p className="text-white/60 font-sans text-sm font-light leading-relaxed">
                        {extrasConfig.description}
                    </p>
                )}
            </div>

            {/* CONTEÚDO ADAPTATIVO (0, 1 OU 2+ VÍDEOS) */}
            {extras.length === 0 ? (
                <div className="w-full max-w-xl mx-auto text-center py-20 px-6 border border-dashed border-white/10 rounded-2xl bg-black/20 z-10">
                    <p className="text-white/30 italic font-serif text-lg">
                        Nenhum conteúdo extra disponível ainda.
                    </p>
                </div>
            ) : extras.length === 1 ? (
                (() => {
                    const item = extras[0];
                    const canDownload =
                        isUnlocked && isDirectVideoUrl(item.video_url);
                    const downloadInfo = canDownload
                        ? buildDownloadHref(
                              item.video_url,
                              item.title || "video-extra",
                              "mp4"
                          )
                        : null;
                    const isStartedThis =
                        downloadedVideoUrl === item.video_url;

                    return (
                        <div className="w-full max-w-3xl mx-auto z-10">
                            <div className="grid grid-cols-1 md:grid-cols-12 bg-black/45 border border-white/10 rounded-2xl overflow-hidden shadow-2xl backdrop-blur-sm">
                                {/* Poster / Thumbnail */}
                                <div
                                    onClick={() => handleCardClick(item)}
                                    className={`md:col-span-5 relative aspect-[4/5] md:aspect-[3/4] bg-black overflow-hidden group ${
                                        isUnlocked || extrasConfig.ctaEnabled
                                            ? "cursor-pointer"
                                            : "cursor-default"
                                    }`}
                                >
                                    {item.thumb ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img
                                            src={item.thumb}
                                            alt={item.title || "Conteúdo extra"}
                                            className={`w-full h-full object-cover transition-all duration-700 ${
                                                !isUnlocked
                                                    ? "blur-sm scale-105 group-hover:scale-110 opacity-50"
                                                    : "opacity-85 group-hover:opacity-100 group-hover:scale-105"
                                            }`}
                                        />
                                    ) : (
                                        <div className="w-full h-full bg-zinc-900 flex items-center justify-center">
                                            <span className="text-white/15 text-xs uppercase tracking-widest">
                                                Sem thumbnail
                                            </span>
                                        </div>
                                    )}

                                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent pointer-events-none" />

                                    <div className="absolute inset-0 flex items-center justify-center">
                                        {isUnlocked ? (
                                            <div className="w-16 h-16 rounded-full bg-catarse-gold/90 text-catarse-moss flex items-center justify-center pl-1 shadow-[0_0_30px_rgba(212,205,168,0.35)] group-hover:scale-110 transition-transform">
                                                <svg
                                                    xmlns="http://www.w3.org/2000/svg"
                                                    viewBox="0 0 24 24"
                                                    fill="currentColor"
                                                    className="w-7 h-7"
                                                >
                                                    <path
                                                        fillRule="evenodd"
                                                        d="M4.5 5.653c0-1.426 1.529-2.33 2.779-1.643l11.54 6.348c1.295.712 1.295 2.573 0 3.285L7.28 19.991c-1.25.687-2.779-.217-2.779-1.643V5.653z"
                                                        clipRule="evenodd"
                                                    />
                                                </svg>
                                            </div>
                                        ) : (
                                            <div className="w-14 h-14 rounded-full border border-white/25 bg-black/50 backdrop-blur-md flex items-center justify-center text-white/75 group-hover:text-catarse-gold group-hover:border-catarse-gold/60 transition-all">
                                                <svg
                                                    xmlns="http://www.w3.org/2000/svg"
                                                    fill="none"
                                                    viewBox="0 0 24 24"
                                                    strokeWidth={1.5}
                                                    stroke="currentColor"
                                                    className="w-6 h-6"
                                                >
                                                    <path
                                                        strokeLinecap="round"
                                                        strokeLinejoin="round"
                                                        d="M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H6.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z"
                                                    />
                                                </svg>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* Detalhes & Ações */}
                                <div className="md:col-span-7 p-6 sm:p-8 md:p-10 flex flex-col justify-center gap-5 text-left">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span
                                            className={`text-[10px] uppercase tracking-widest px-3 py-1 rounded-full border font-bold ${
                                                isUnlocked
                                                    ? "bg-catarse-gold/15 border-catarse-gold/40 text-catarse-gold"
                                                    : "bg-white/5 border-white/10 text-white/60"
                                            }`}
                                        >
                                            {isUnlocked
                                                ? "Liberado para assistir"
                                                : "Conteúdo Exclusivo"}
                                        </span>

                                        {item.duration && (
                                            <span className="text-[10px] text-catarse-gold border border-catarse-gold/30 px-2.5 py-1 rounded-full font-mono">
                                                {item.duration}
                                            </span>
                                        )}
                                    </div>

                                    <h2 className="font-serif italic text-3xl md:text-4xl text-catarse-cream leading-tight">
                                        {item.title || "Vídeo Extra"}
                                    </h2>

                                    {isUnlocked ? (
                                        item.video_url ? (
                                            <div className="flex flex-wrap items-center gap-3 pt-2">
                                                <button
                                                    type="button"
                                                    onClick={() => setActiveVideo(item)}
                                                    className="px-6 py-3.5 bg-catarse-gold text-catarse-moss font-bold text-xs uppercase tracking-widest rounded-lg hover:bg-white transition-all flex items-center gap-2 shadow-lg shadow-catarse-gold/10 cursor-pointer"
                                                >
                                                    <svg
                                                        xmlns="http://www.w3.org/2000/svg"
                                                        viewBox="0 0 24 24"
                                                        fill="currentColor"
                                                        className="w-4 h-4"
                                                    >
                                                        <path
                                                            fillRule="evenodd"
                                                            d="M4.5 5.653c0-1.426 1.529-2.33 2.779-1.643l11.54 6.348c1.295.712 1.295 2.573 0 3.285L7.28 19.991c-1.25.687-2.779-.217-2.779-1.643V5.653z"
                                                            clipRule="evenodd"
                                                        />
                                                    </svg>
                                                    Assistir Vídeo
                                                </button>

                                                {downloadInfo && (
                                                    <a
                                                        href={downloadInfo.href}
                                                        target={
                                                            downloadInfo.isExternal
                                                                ? "_blank"
                                                                : undefined
                                                        }
                                                        rel={
                                                            downloadInfo.isExternal
                                                                ? "noreferrer"
                                                                : undefined
                                                        }
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            markDownloadStarted(
                                                                item.video_url
                                                            );
                                                        }}
                                                        className="px-5 py-3.5 border border-white/20 text-white hover:border-catarse-gold hover:text-catarse-gold font-bold text-xs uppercase tracking-widest rounded-lg transition-all flex items-center gap-2 cursor-pointer"
                                                    >
                                                        {isStartedThis ? (
                                                            <svg
                                                                xmlns="http://www.w3.org/2000/svg"
                                                                fill="none"
                                                                viewBox="0 0 24 24"
                                                                strokeWidth={2}
                                                                stroke="currentColor"
                                                                className="w-4 h-4 text-catarse-gold"
                                                            >
                                                                <path
                                                                    strokeLinecap="round"
                                                                    strokeLinejoin="round"
                                                                    d="m4.5 12.75 6 6 9-13.5"
                                                                />
                                                            </svg>
                                                        ) : (
                                                            <svg
                                                                xmlns="http://www.w3.org/2000/svg"
                                                                fill="none"
                                                                viewBox="0 0 24 24"
                                                                strokeWidth={1.8}
                                                                stroke="currentColor"
                                                                className="w-4 h-4"
                                                            >
                                                                <path
                                                                    strokeLinecap="round"
                                                                    strokeLinejoin="round"
                                                                    d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12m4.5 4.5V3"
                                                                />
                                                            </svg>
                                                        )}
                                                        {isStartedThis
                                                            ? "Download Iniciado"
                                                            : "Baixar Vídeo"}
                                                    </a>
                                                )}
                                            </div>
                                        ) : (
                                            <p className="text-xs text-white/40 italic">
                                                O link deste vídeo está sendo finalizado.
                                            </p>
                                        )
                                    ) : (
                                        <p className="text-xs text-white/45 leading-relaxed">
                                            Disponível para assistir em alta definição e baixar assim que o conteúdo for liberado.
                                        </p>
                                    )}
                                </div>
                            </div>
                        </div>
                    );
                })()
            ) : (
                <div className={multiGridClass}>
                    {extras.map((item, index) => {
                        const isLocked = !isUnlocked;
                        const canDownload =
                            isUnlocked && isDirectVideoUrl(item.video_url);
                        const downloadInfo = canDownload
                            ? buildDownloadHref(
                                  item.video_url,
                                  item.title || `extra-${index + 1}`,
                                  "mp4"
                              )
                            : null;
                        const isStartedThis =
                            downloadedVideoUrl === item.video_url;

                        return (
                            <div
                                key={index}
                                onClick={() => handleCardClick(item)}
                                className={`group relative aspect-[4/5] md:aspect-[3/4] rounded-xl bg-black border border-white/10 hover:border-catarse-gold/50 overflow-hidden shadow-xl transition-all duration-300 ${
                                    isUnlocked || extrasConfig.ctaEnabled
                                        ? "cursor-pointer"
                                        : "cursor-default"
                                }`}
                            >
                                {item.thumb ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                        src={item.thumb}
                                        alt={item.title || `Extra ${index + 1}`}
                                        className={`w-full h-full object-cover transition-all duration-700 ${
                                            isLocked
                                                ? "blur-sm scale-105 group-hover:scale-110 opacity-50"
                                                : "opacity-85 group-hover:opacity-100 group-hover:scale-105"
                                        }`}
                                    />
                                ) : (
                                    <div className="w-full h-full bg-zinc-900 flex items-center justify-center">
                                        <span className="text-white/10 text-xs uppercase tracking-widest">
                                            Sem thumbnail
                                        </span>
                                    </div>
                                )}

                                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/15 to-transparent pointer-events-none" />

                                {isLocked ? (
                                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 pointer-events-none">
                                        <div className="w-12 h-12 rounded-full border border-white/20 bg-white/5 backdrop-blur-md flex items-center justify-center text-white/60 group-hover:text-catarse-gold group-hover:border-catarse-gold/50 transition-all">
                                            <svg
                                                xmlns="http://www.w3.org/2000/svg"
                                                fill="none"
                                                viewBox="0 0 24 24"
                                                strokeWidth={1.5}
                                                stroke="currentColor"
                                                className="w-5 h-5"
                                            >
                                                <path
                                                    strokeLinecap="round"
                                                    strokeLinejoin="round"
                                                    d="M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H6.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z"
                                                />
                                            </svg>
                                        </div>
                                        {extrasConfig.ctaEnabled && (
                                            <span className="text-[10px] uppercase tracking-widest text-catarse-gold opacity-0 group-hover:opacity-100 transition-opacity">
                                                Desbloquear
                                            </span>
                                        )}
                                    </div>
                                ) : (
                                    <>
                                        {downloadInfo && (
                                            <a
                                                href={downloadInfo.href}
                                                target={
                                                    downloadInfo.isExternal
                                                        ? "_blank"
                                                        : undefined
                                                }
                                                rel={
                                                    downloadInfo.isExternal
                                                        ? "noreferrer"
                                                        : undefined
                                                }
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    markDownloadStarted(
                                                        item.video_url
                                                    );
                                                }}
                                                className={`absolute top-3 right-3 z-20 p-2.5 rounded-full bg-black/70 border border-white/15 ${
                                                    isStartedThis
                                                        ? "text-catarse-gold border-catarse-gold/50"
                                                        : "text-white/85"
                                                } hover:bg-catarse-gold hover:text-catarse-moss hover:border-catarse-gold transition-all cursor-pointer`}
                                                title="Baixar vídeo"
                                                aria-label="Baixar vídeo"
                                            >
                                                {isStartedThis ? (
                                                    <svg
                                                        xmlns="http://www.w3.org/2000/svg"
                                                        fill="none"
                                                        viewBox="0 0 24 24"
                                                        strokeWidth={2}
                                                        stroke="currentColor"
                                                        className="w-4 h-4"
                                                    >
                                                        <path
                                                            strokeLinecap="round"
                                                            strokeLinejoin="round"
                                                            d="m4.5 12.75 6 6 9-13.5"
                                                        />
                                                    </svg>
                                                ) : (
                                                    <svg
                                                        xmlns="http://www.w3.org/2000/svg"
                                                        fill="none"
                                                        viewBox="0 0 24 24"
                                                        strokeWidth={1.8}
                                                        stroke="currentColor"
                                                        className="w-4 h-4"
                                                    >
                                                        <path
                                                            strokeLinecap="round"
                                                            strokeLinejoin="round"
                                                            d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12m4.5 4.5V3"
                                                        />
                                                    </svg>
                                                )}
                                            </a>
                                        )}

                                        {item.video_url && (
                                            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                                                <div className="w-14 h-14 rounded-full bg-catarse-gold/90 text-catarse-moss flex items-center justify-center pl-1 shadow-2xl group-hover:scale-110 transition-transform">
                                                    <svg
                                                        xmlns="http://www.w3.org/2000/svg"
                                                        viewBox="0 0 24 24"
                                                        fill="currentColor"
                                                        className="w-6 h-6"
                                                    >
                                                        <path
                                                            fillRule="evenodd"
                                                            d="M4.5 5.653c0-1.426 1.529-2.33 2.779-1.643l11.54 6.348c1.295.712 1.295 2.573 0 3.285L7.28 19.991c-1.25.687-2.779-.217-2.779-1.643V5.653z"
                                                            clipRule="evenodd"
                                                        />
                                                    </svg>
                                                </div>
                                            </div>
                                        )}
                                    </>
                                )}

                                <div className="absolute bottom-0 left-0 w-full p-6 pointer-events-none">
                                    {item.duration && (
                                        <span className="text-[10px] text-catarse-gold border border-catarse-gold/30 px-2.5 py-0.5 rounded-full mb-2 inline-block font-mono">
                                            {item.duration}
                                        </span>
                                    )}
                                    <h3 className="font-serif italic text-2xl text-white group-hover:text-catarse-gold transition-colors">
                                        {item.title}
                                    </h3>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* BOTÃO DE AÇÃO (EDITÁVEL E ATIVÁVEL/DESATIVÁVEL PELO ADMIN) */}
            {extrasConfig.ctaEnabled && (
                <div className="mt-14 z-10">
                    <a
                        href={ctaHref}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-3 px-8 py-4 rounded-lg bg-catarse-gold text-catarse-moss font-bold text-xs uppercase tracking-widest hover:bg-white transition-colors shadow-[0_0_30px_rgba(212,205,168,0.2)]"
                    >
                        {extrasConfig.ctaMode === "contact" && (
                            <svg
                                xmlns="http://www.w3.org/2000/svg"
                                fill="none"
                                viewBox="0 0 24 24"
                                strokeWidth={1.8}
                                stroke="currentColor"
                                className="w-4 h-4"
                            >
                                <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    d="M8.625 9.75a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0H8.25m4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0H12m4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0h-.375m-13.5 3.01c0 1.6 1.123 2.994 2.707 3.227 1.087.16 2.185.283 3.293.369V21l4.184-4.183a1.14 1.14 0 0 1 .778-.332 48.294 48.294 0 0 0 5.83-.498c1.585-.233 2.708-1.626 2.708-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0 0 12 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018Z"
                                />
                            </svg>
                        )}
                        <span>{ctaLabel}</span>
                    </a>
                </div>
            )}

            {/* PLAYER DE VÍDEO NATIVO (<dialog>) */}
            <dialog
                ref={dialogRef}
                aria-labelledby="extra-player-title"
                {...({ closedby: "any" } as Record<string, string>)}
                onClose={handleDialogClose}
                className="m-auto w-[min(94vw,960px)] max-h-[92dvh] bg-[#0B110B] text-catarse-cream border border-white/15 rounded-2xl p-0 shadow-2xl backdrop:bg-black/85 backdrop:backdrop-blur-md open:flex open:flex-col overflow-hidden"
            >
                {activeVideo && (
                    <>
                        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-white/10 bg-black/50">
                            <div className="min-w-0">
                                <h1
                                    id="extra-player-title"
                                    className="font-serif italic text-xl text-catarse-gold truncate"
                                >
                                    {activeVideo.title || "Vídeo Extra"}
                                </h1>
                                {activeVideo.duration && (
                                    <p className="text-[10px] font-mono uppercase tracking-widest text-white/40 mt-0.5">
                                        {activeVideo.duration}
                                    </p>
                                )}
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                                {isDirectVideoUrl(activeVideo.video_url) &&
                                    (() => {
                                        const downloadInfo = buildDownloadHref(
                                            activeVideo.video_url,
                                            activeVideo.title || "video-extra",
                                            "mp4"
                                        );
                                        const isStartedThis =
                                            downloadedVideoUrl ===
                                            activeVideo.video_url;

                                        return (
                                            <a
                                                href={downloadInfo.href}
                                                target={
                                                    downloadInfo.isExternal
                                                        ? "_blank"
                                                        : undefined
                                                }
                                                rel={
                                                    downloadInfo.isExternal
                                                        ? "noreferrer"
                                                        : undefined
                                                }
                                                onClick={() =>
                                                    markDownloadStarted(
                                                        activeVideo.video_url
                                                    )
                                                }
                                                className="px-4 py-2 rounded-full bg-catarse-gold text-catarse-moss font-bold text-[10px] uppercase tracking-widest hover:bg-white transition-all flex items-center gap-1.5 cursor-pointer"
                                            >
                                                {isStartedThis ? (
                                                    <svg
                                                        xmlns="http://www.w3.org/2000/svg"
                                                        fill="none"
                                                        viewBox="0 0 24 24"
                                                        strokeWidth={2.2}
                                                        stroke="currentColor"
                                                        className="w-3.5 h-3.5"
                                                    >
                                                        <path
                                                            strokeLinecap="round"
                                                            strokeLinejoin="round"
                                                            d="m4.5 12.75 6 6 9-13.5"
                                                        />
                                                    </svg>
                                                ) : (
                                                    <svg
                                                        xmlns="http://www.w3.org/2000/svg"
                                                        fill="none"
                                                        viewBox="0 0 24 24"
                                                        strokeWidth={2}
                                                        stroke="currentColor"
                                                        className="w-3.5 h-3.5"
                                                    >
                                                        <path
                                                            strokeLinecap="round"
                                                            strokeLinejoin="round"
                                                            d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12m4.5 4.5V3"
                                                        />
                                                    </svg>
                                                )}
                                                <span>
                                                    {isStartedThis
                                                        ? "Iniciado"
                                                        : "Baixar"}
                                                </span>
                                            </a>
                                        );
                                    })()}

                                <button
                                    type="button"
                                    autoFocus
                                    onClick={closePlayer}
                                    className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                                    title="Fechar player"
                                    aria-label="Fechar player"
                                >
                                    <svg
                                        xmlns="http://www.w3.org/2000/svg"
                                        fill="none"
                                        viewBox="0 0 24 24"
                                        strokeWidth={2}
                                        stroke="currentColor"
                                        className="w-5 h-5"
                                    >
                                        <path
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            d="M6 18 18 6M6 6l12 12"
                                        />
                                    </svg>
                                </button>
                            </div>
                        </div>

                        <div className="p-4 sm:p-6 flex items-center justify-center bg-black overflow-auto">
                            {isDirectVideoUrl(activeVideo.video_url) ? (
                                <video
                                    ref={videoRef}
                                    key={activeVideo.video_url}
                                    src={activeVideo.video_url}
                                    poster={activeVideo.thumb || undefined}
                                    controls
                                    playsInline
                                    autoPlay
                                    preload="metadata"
                                    className="max-h-[74dvh] max-w-full w-auto h-auto rounded-xl bg-black shadow-2xl"
                                />
                            ) : (
                                <div className="w-full max-w-4xl aspect-video bg-black rounded-xl overflow-hidden">
                                    <ReactPlayer
                                        url={activeVideo.video_url}
                                        width="100%"
                                        height="100%"
                                        controls
                                        playing
                                    />
                                </div>
                            )}
                        </div>
                    </>
                )}
            </dialog>
        </div>
    );
}
