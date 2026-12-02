"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import dynamic from 'next/dynamic';
import { normalizeR2PublicUrl } from "@/app/lib/r2-url";

const ReactPlayer = dynamic(() => import('react-player'), { ssr: false }) as any;

const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || "https://ltvqklvtoufhracpwmor.supabase.co",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "sb_publishable_uFkOQNB6eZF4FRBemyt7-A_fx9_ENMt"
);

export default function PremierePage() {
    const router = useRouter();

    const [user, setUser] = useState<any>(null);
    const [loading, setLoading] = useState(true);

    const [hasStarted, setHasStarted] = useState(false);
    const [isPlaying, setIsPlaying] = useState(false);
    const [played, setPlayed] = useState(0);
    const [duration, setDuration] = useState(0);
    const [showControls, setShowControls] = useState(false);
    const [isIOS, setIsIOS] = useState(false);

    const playerRef = useRef<any>(null);
    const controlsTimeoutRef = useRef<NodeJS.Timeout | null>(null);

    useEffect(() => {
        setIsIOS(/iPad|iPhone|iPod/.test(navigator.userAgent));
        const fetchData = async () => {
            const storedUser = localStorage.getItem("catarse_user");
            if (!storedUser) {
                router.replace("/");
                return;
            }
            const parsedUser = JSON.parse(storedUser);

            // --- CORREÇÃO: Busca pelo ID ---
            const { data } = await supabase
                .from("clients")
                .select("*")
                .eq("id", parsedUser.id) // Mudou de access_code para id
                .single();

            const normalizedClient = data
                ? {
                    ...data,
                    video_url: data.video_url ? normalizeR2PublicUrl(data.video_url) : data.video_url,
                    video_cover: data.video_cover ? normalizeR2PublicUrl(data.video_cover) : data.video_cover,
                    download_url: data.download_url ? normalizeR2PublicUrl(data.download_url) : data.download_url,
                }
                : null;

            setUser(normalizedClient);
            setLoading(false);
        };
        fetchData();
    }, [router]);

    // Estados e função para download via JavaScript (CORS habilitado no Cloudflare R2)
    const [downloading, setDownloading] = useState(false);
    const [downloadProgress, setDownloadProgress] = useState(0);

    const handleDownload = async (e: React.MouseEvent) => {
        e.preventDefault();
        if (!user?.download_url || downloading) return;

        setDownloading(true);
        setDownloadProgress(0);

        try {
            const response = await fetch(user.download_url);
            if (!response.ok) throw new Error("Erro de rede");
            
            const contentLength = response.headers.get("content-length");
            const totalBytes = contentLength ? parseInt(contentLength, 10) : 0;
            
            if (totalBytes > 0 && response.body) {
                const reader = response.body.getReader();
                let loadedBytes = 0;
                const chunks = [];
                
                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;
                    chunks.push(value);
                    loadedBytes += value.length;
                    setDownloadProgress(Math.round((loadedBytes / totalBytes) * 100));
                }
                
                const blob = new Blob(chunks);
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                const filename = user.download_url.split("/").pop() || `${user.project_name || "filme"}.mp4`;
                a.download = filename;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                window.URL.revokeObjectURL(url);
            } else {
                const blob = await response.blob();
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                const filename = user.download_url.split("/").pop() || `${user.project_name || "filme"}.mp4`;
                a.download = filename;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                window.URL.revokeObjectURL(url);
            }
        } catch (error) {
            console.error("Erro no download:", error);
            // Fallback caso ocorra erro (ex: CORS ou limite de memória)
            window.open(user.download_url, "_blank");
        } finally {
            setDownloading(false);
            setDownloadProgress(0);
        }
    };

    // Controle de Tela Cheia Customizado (Cross-browser com suporte total a Safari/Chrome/Firefox/iOS)
    const playerContainerRef = useRef<HTMLDivElement | null>(null);
    const [isFullscreen, setIsFullscreen] = useState(false);

    useEffect(() => {
        const handleFullscreenChange = () => {
            setIsFullscreen(
                !!document.fullscreenElement ||
                !!(document as any).webkitFullscreenElement ||
                !!(document as any).mozFullScreenElement ||
                !!(document as any).msFullscreenElement
            );
        };
        document.addEventListener("fullscreenchange", handleFullscreenChange);
        document.addEventListener("webkitfullscreenchange", handleFullscreenChange);
        document.addEventListener("mozfullscreenchange", handleFullscreenChange);
        document.addEventListener("msfullscreenchange", handleFullscreenChange);

        return () => {
            document.removeEventListener("fullscreenchange", handleFullscreenChange);
            document.removeEventListener("webkitfullscreenchange", handleFullscreenChange);
            document.removeEventListener("mozfullscreenchange", handleFullscreenChange);
            document.removeEventListener("msfullscreenchange", handleFullscreenChange);
        };
    }, []);

    const toggleFullscreen = () => {
        if (!playerContainerRef.current) return;

        const elem = playerContainerRef.current as any;

        if (!document.fullscreenElement && 
            !(document as any).webkitFullscreenElement && 
            !(document as any).mozFullScreenElement && 
            !(document as any).msFullscreenElement) {
            
            if (elem.requestFullscreen) {
                elem.requestFullscreen();
            } else if (elem.webkitRequestFullscreen) {
                elem.webkitRequestFullscreen();
            } else if (elem.mozRequestFullScreen) {
                elem.mozRequestFullScreen();
            } else if (elem.msRequestFullscreen) {
                elem.msRequestFullscreen();
            }
        } else {
            const doc = document as any;
            if (doc.exitFullscreen) {
                doc.exitFullscreen();
            } else if (doc.webkitExitFullscreen) {
                doc.webkitExitFullscreen();
            } else if (doc.mozCancelFullScreen) {
                doc.mozCancelFullScreen();
            } else if (doc.msExitFullscreen) {
                doc.msExitFullscreen();
            }
        }
    };

    const handleMouseMove = () => {
        setShowControls(true);
        if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
        if (isPlaying) {
            controlsTimeoutRef.current = setTimeout(() => {
                setShowControls(false);
            }, 3000);
        }
    };

    const formatTime = (seconds: number) => {
        if (!seconds) return "00:00";
        const date = new Date(seconds * 1000);
        const mm = date.getUTCMinutes();
        const ss = date.getUTCSeconds().toString().padStart(2, "0");
        return `${mm}:${ss}`;
    };

    const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
        const newTime = parseFloat(e.target.value);
        setPlayed(newTime);
        if (playerRef.current) {
            playerRef.current.seekTo(newTime);
        }
    };

    const startSession = () => {
        setHasStarted(true);
        setIsPlaying(true);
    };

    if (loading) return <div className="min-h-screen bg-catarse-moss"></div>;

    if (!user?.video_url) return null;

    return (
        <div className="min-h-screen bg-black flex flex-col items-center relative overflow-x-hidden">

            <nav className={`w-full px-6 py-6 flex justify-between items-center absolute top-0 z-50 transition-opacity duration-500 ${hasStarted && !showControls ? 'opacity-0' : 'opacity-100'} pointer-events-none`}>
                <Link href="/dashboard" className="flex items-center gap-2 text-white/60 hover:text-catarse-gold transition-colors text-xs uppercase tracking-widest pointer-events-auto">
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18" />
                    </svg>
                    Voltar
                </Link>
                <div className="relative w-24 h-8 pointer-events-auto">
                    <Image src="/logo.png" alt="Logo" fill className="object-contain opacity-50" />
                </div>
            </nav>

            <div
                ref={playerContainerRef}
                className={`w-full relative group flex items-center justify-center bg-black overflow-hidden transition-all duration-300 ${isFullscreen ? 'h-screen' : 'h-[60vh] md:h-[85vh]'}`}
                onMouseMove={handleMouseMove}
                onMouseLeave={() => setShowControls(false)}
                onClick={() => {
                    if (hasStarted) setIsPlaying(!isPlaying);
                }}
            >
                {!hasStarted && (
                    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black">
                        <img
                            src={user.video_cover || "/filme.jpg"}
                            alt="Capa"
                            className="absolute inset-0 w-full h-full object-cover opacity-60"
                        />
                        <div className="absolute inset-0 bg-black/40"></div>

                        <button
                            className="relative z-50 w-24 h-24 rounded-full bg-catarse-gold/90 backdrop-blur-sm flex items-center justify-center pl-2 shadow-[0_0_50px_rgba(212,205,168,0.3)] animate-pulse hover:scale-110 transition-transform duration-300"
                            onClick={(e) => {
                                e.stopPropagation();
                                startSession();
                            }}
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-10 h-10 text-catarse-moss">
                                <path fillRule="evenodd" d="M4.5 5.653c0-1.426 1.529-2.33 2.779-1.643l11.54 6.348c1.295.712 1.295 2.573 0 3.285L7.28 19.991c-1.25.687-2.779-.217-2.779-1.643V5.653z" clipRule="evenodd" />
                            </svg>
                        </button>
                    </div>
                )}

                {hasStarted && (
                    <>
                        {/* @ts-ignore */}
                        <ReactPlayer
                            key={user.video_url}
                            ref={playerRef}
                            url={user.video_url}
                            width="100%"
                            height="100%"
                            playing={isPlaying}
                            volume={0.8}
                            controls={false}
                            onProgress={(state: any) => setPlayed(state.played)}
                            onDuration={setDuration}
                            onEnded={() => setIsPlaying(false)}
                            style={{ position: 'absolute', top: 0, left: 0 }}
                            config={{
                                file: {
                                    forceHLS: user.video_url?.includes(".m3u8") && !isIOS,
                                    attributes: {
                                        playsInline: true,
                                        webkitPlaysInline: "true",
                                        controlsList: "nodownload"
                                    }
                                }
                            }}
                        />

                        {!isPlaying && (
                            <div className="absolute inset-0 z-40 flex items-center justify-center pointer-events-none">
                                <div className="w-20 h-20 rounded-full bg-black/50 backdrop-blur-sm flex items-center justify-center pl-1 text-white">
                                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-8 h-8">
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.348a1.125 1.125 0 0 1 0 1.971l-11.54 6.347a1.125 1.125 0 0 1-1.667-.985V5.653Z" />
                                    </svg>
                                </div>
                            </div>
                        )}

                        <div
                            className={`absolute bottom-0 left-0 w-full p-6 bg-gradient-to-t from-black/90 to-transparent z-50 transition-opacity duration-500 ${!isPlaying || showControls ? 'opacity-100' : 'opacity-0'}`}
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="w-full h-1 bg-white/20 rounded-full cursor-pointer mb-4 relative group/bar hover:h-2 transition-all">
                                <div
                                    className="h-full bg-catarse-gold relative rounded-full"
                                    style={{ width: `${played * 100}%` }}
                                >
                                    <div className="absolute right-0 top-1/2 -translate-y-1/2 w-3 h-3 bg-catarse-gold rounded-full shadow-lg opacity-0 group-hover/bar:opacity-100 transition-opacity scale-125"></div>
                                </div>
                                <input
                                    type="range" min={0} max={0.999999} step="any"
                                    value={played}
                                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                    onChange={handleSeek}
                                />
                            </div>

                            <div className="flex justify-between items-center text-xs uppercase tracking-widest font-medium text-white/80">
                                <div className="flex items-center gap-6">
                                    <button onClick={() => setIsPlaying(!isPlaying)} className="hover:text-catarse-gold transition-colors">
                                        {isPlaying ? "Pausar" : "Play"}
                                    </button>
                                    <span>{formatTime(played * duration)} / {formatTime(duration)}</span>
                                </div>
                                <div className="flex items-center gap-4">
                                    <span className="text-catarse-gold/50 text-[10px]">4K HDR</span>
                                    <button
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            toggleFullscreen();
                                        }}
                                        className="hover:text-catarse-gold transition-colors p-1"
                                        title={isFullscreen ? "Sair da tela cheia" : "Tela cheia"}
                                    >
                                        {isFullscreen ? (
                                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                                                <path strokeLinecap="round" strokeLinejoin="round" d="M9 9V4.5M9 9H4.5M9 9 3.75 3.75M9 15v4.5M9 15H4.5M9 15l-5.25 5.25M15 9V4.5M15 9h4.5M15 9l5.25-5.25M15 15v4.5M15 15h4.5M15 15l5.25 5.25" />
                                            </svg>
                                        ) : (
                                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                                                <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75v4.5m0-4.5h-4.5m4.5 0L15 9m5.25 11.25v-4.5m0 4.5h-4.5m4.5 0-5.25-5.25" />
                                            </svg>
                                        )}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </>
                )}
            </div>

            <div className="w-full max-w-5xl px-6 py-12 grid grid-cols-1 md:grid-cols-3 gap-12">
                <div className="md:col-span-2 space-y-6">
                    <span className="text-catarse-gold text-xs uppercase tracking-[0.3em]">Official Premiere</span>
                    <h1 className="font-serif italic text-5xl md:text-6xl text-white leading-tight">{user.project_name}</h1>
                    <p className="text-white/60 font-light leading-relaxed max-w-xl">
                        Esta obra é o resultado da fusão entre a memória e a arte.
                    </p>
                </div>
                <div className="space-y-4">
                    <h3 className="text-white/40 text-xs uppercase tracking-widest mb-6">Arquivos de Entrega</h3>
                    <a
                        href={user.download_url || "#"}
                        onClick={handleDownload}
                        className={`flex items-center justify-between p-4 border rounded transition-colors group ${(!user.download_url || downloading) ? 'border-white/5 bg-[#C9A96E]/5 cursor-not-allowed opacity-50' : 'border-white/20 hover:border-catarse-gold hover:bg-white/5 cursor-pointer'}`}
                    >
                        <div className="flex items-center gap-4">
                            <div className="w-10 h-10 rounded bg-white/10 flex items-center justify-center text-white group-hover:text-catarse-gold transition-colors">
                                {downloading ? (
                                    <svg className="animate-spin h-5 w-5 text-catarse-gold" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                    </svg>
                                ) : (
                                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12m4.5 4.5V3" />
                                    </svg>
                                )}
                            </div>
                            <div>
                                <span className="block text-white text-sm font-medium">
                                    {downloading ? `Baixando... (${downloadProgress}%)` : "Download Original"}
                                </span>
                                <span className="text-white/40 text-xs">
                                    {downloading ? "Aguarde o carregamento do arquivo" : "Arquivo Master"}
                                </span>
                            </div>
                        </div>
                    </a>
                </div>
            </div>
        </div>
    );
}