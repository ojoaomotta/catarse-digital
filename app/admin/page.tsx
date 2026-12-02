"use client";

import { useState, useEffect } from "react";
import { createClient } from "@supabase/supabase-js";
import Image from "next/image";
import {
    getPhotoAlbumStats,
    isPhotoOptimized,
    normalizePhotoAlbum,
    PhotoCategory,
    PhotoItem,
} from "@/app/lib/photo-album";
import { generateOptimizedVariants } from "@/app/lib/image-optimizer";
import { AlbumPhotoImage } from "@/app/components/AlbumPhotoImage";
import { isPrivateR2Url, normalizeR2PublicUrl } from "@/app/lib/r2-url";
import {
    buildExtrasPayload,
    DEFAULT_EXTRAS_CONFIG,
    ExtrasConfig,
    ExtraVideoItem,
    normalizeExtrasData,
} from "@/app/lib/extras";

// Funções auxiliares para parse seguro de JSON vindo do banco de dados (evitando falhas em registros legados)
const parseJsonIfNeeded = (val: any): any => {
    if (typeof val === "string") {
        try {
            return JSON.parse(val);
        } catch (e) {
            return val;
        }
    }
    return val;
};

const getSafeArray = (val: any): any[] => {
    if (val === null || val === undefined) return [];
    const parsed = parseJsonIfNeeded(val);
    return Array.isArray(parsed) ? parsed : [];
};

const getSafeObject = (val: any): Record<string, any> | null => {
    if (val === null || val === undefined) return null;
    const parsed = parseJsonIfNeeded(val);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed;
    }
    return null;
};

const renderSafeValue = (val: any): string => {
    if (val === null || val === undefined) return "";
    if (typeof val === "object") {
        try {
            return JSON.stringify(val);
        } catch {
            return "[Objeto]";
        }
    }
    return String(val);
};

const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || "https://ltvqklvtoufhracpwmor.supabase.co",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "sb_publishable_uFkOQNB6eZF4FRBemyt7-A_fx9_ENMt"
);

export default function AdminPanel() {
    const [isAuthenticated, setIsAuthenticated] = useState(false);
    const [passwordInput, setPasswordInput] = useState("");
    const [dbPassword, setDbPassword] = useState<string | null>(null);

    const [clients, setClients] = useState<any[]>([]);
    const [editingClient, setEditingClient] = useState<any>(null);
    const [isCreating, setIsCreating] = useState(false);
    const [activeTab, setActiveTab] = useState<'clients' | 'portfolio' | 'settings'>('clients');

    // Formulário de Cliente
    const [formData, setFormData] = useState({
        name: "",
        username: "",
        password: "",
        project_name: "",
        status: "Contrato",
        video_url: "",
        video_cover: "",
        download_url: "",
        contract_url: ""
    });

    // Briefing Dinâmico e Respostas
    const [briefingQuestions, setBriefingQuestions] = useState<{title: string; question: string}[]>([]);
    const [clientBriefingData, setClientBriefingData] = useState<Record<string, string> | null>(null);

    // Conteúdos Extras (Fragmentos Ocultos)
    const [extras, setExtras] = useState<ExtraVideoItem[]>([]);
    const [extrasConfig, setExtrasConfig] = useState<ExtrasConfig>({
        ...DEFAULT_EXTRAS_CONFIG,
    });
    const [newExtra, setNewExtra] = useState<ExtraVideoItem>({
        title: "",
        thumb: "",
        video_url: "",
        duration: "",
    });
    const [editingExtraIndex, setEditingExtraIndex] = useState<number | null>(null);
    const [extrasUnlocked, setExtrasUnlocked] = useState(false);
    const [savingExtras, setSavingExtras] = useState(false);
    const [r2ConvertedNotice, setR2ConvertedNotice] = useState(false);

    // Portfólio Global (Antes e Depois)
    const [portfolioItems, setPortfolioItems] = useState<any[]>([]);
    const [newPortfolioItem, setNewPortfolioItem] = useState({
        title: "",
        before_img: "",
        after_img: ""
    });

    // Alteração de Senha Mestra
    const [passwordData, setPasswordData] = useState({
        currentPassword: "",
        newPassword: "",
        confirmPassword: ""
    });

    const [uploading, setUploading] = useState(false);
    const [uploadField, setUploadField] = useState<string | null>(null); // Rastreia qual campo está fazendo upload

    // Ativação / Desativação de Recursos
    const [briefingEnabled, setBriefingEnabled] = useState(true);
    const [extrasEnabled, setExtrasEnabled] = useState(true);

    // Entregáveis (Vídeo vs Fotos)
    const [hasVideo, setHasVideo] = useState(true);
    const [hasPhotos, setHasPhotos] = useState(false);
    const [photoAlbum, setPhotoAlbum] = useState<PhotoItem[]>([]);
    const [clientFavoritePhotos, setClientFavoritePhotos] = useState<string[]>([]);
    const [onlyFavoritesFilter, setOnlyFavoritesFilter] = useState(false);
    const [photosDownloadUrl, setPhotosDownloadUrl] = useState("");

    // Estado do Upload em Lote de Fotos (por categoria: original | edited)
    const [batchUploadingCategory, setBatchUploadingCategory] = useState<PhotoCategory | null>(null);
    const [batchProgress, setBatchProgress] = useState({ current: 0, total: 0, percent: 0 });
    const [bulkUrlsText, setBulkUrlsText] = useState("");
    const [bulkPasteCategory, setBulkPasteCategory] = useState<PhotoCategory | null>(null);
    const [optimizingAlbum, setOptimizingAlbum] = useState(false);
    const [optimizeProgress, setOptimizeProgress] = useState({ current: 0, total: 0, percent: 0 });
    const [expandedAdminCategories, setExpandedAdminCategories] = useState<Record<PhotoCategory, boolean>>({
        original: false,
        edited: false,
    });

    // 1. Carregar a senha atual do banco ao montar
    useEffect(() => {
        const fetchDbPassword = async () => {
            try {
                const { data, error } = await supabase
                    .from("admin_settings")
                    .select("value")
                    .eq("key", "admin_password")
                    .single();

                if (!error && data?.value) {
                    setDbPassword(data.value);
                } else {
                    // Fallback para a senha mestra dura se a tabela ainda não existir
                    setDbPassword("catarse2026");
                }
            } catch (err) {
                setDbPassword("catarse2026");
            }
        };
        fetchDbPassword();
    }, []);

    // 2. Ações de Login e Autenticação
    const handleAdminLogin = () => {
        const correctPassword = dbPassword || "catarse2026";
        if (passwordInput === correctPassword) {
            setIsAuthenticated(true);
            fetchClients();
            fetchPortfolio();
        } else {
            alert("Senha mestra incorreta.");
        }
    };

    const handlePasswordChange = async (e: React.FormEvent) => {
        e.preventDefault();
        const correctPassword = dbPassword || "catarse2026";

        if (passwordData.currentPassword !== correctPassword) {
            alert("A senha mestra atual inserida está incorreta.");
            return;
        }

        if (passwordData.newPassword !== passwordData.confirmPassword) {
            alert("A nova senha e a confirmação não coincidem.");
            return;
        }

        if (passwordData.newPassword.length < 4) {
            alert("A nova senha deve ter no mínimo 4 caracteres.");
            return;
        }

        try {
            // Tenta atualizar no banco
            const { error } = await supabase
                .from("admin_settings")
                .upsert({ key: "admin_password", value: passwordData.newPassword }, { onConflict: "key" });

            if (error) {
                throw error;
            }

            setDbPassword(passwordData.newPassword);
            setPasswordData({ currentPassword: "", newPassword: "", confirmPassword: "" });
            alert("Senha mestra atualizada com sucesso no banco de dados!");
        } catch (err: any) {
            alert("Não foi possível atualizar no banco. Certifique-se de ter criado a tabela 'admin_settings' no painel do Supabase. Erro: " + err.message);
        }
    };

    // 3. Gerenciamento de Clientes
    const fetchClients = async () => {
        const { data } = await supabase
            .from("clients")
            .select("*")
            .order("created_at", { ascending: false });

        if (data) setClients(data);
    };

    const convertUrlField = (rawValue: string): string => {
        if (isPrivateR2Url(rawValue)) {
            setR2ConvertedNotice(true);
            window.setTimeout(() => setR2ConvertedNotice(false), 3200);
            return normalizeR2PublicUrl(rawValue);
        }
        return rawValue;
    };

    const startEdit = (client: any) => {
        setEditingClient(client);
        setIsCreating(false);
        setFormData({
            name: client.name || "",
            username: client.username || "",
            password: client.password || "",
            project_name: client.project_name || "",
            status: client.status || "Contrato",
            video_url: normalizeR2PublicUrl(client.video_url || ""),
            video_cover: normalizeR2PublicUrl(client.video_cover || ""),
            download_url: normalizeR2PublicUrl(client.download_url || ""),
            contract_url: client.contract_url || ""
        });
        setBriefingQuestions(getSafeArray(client.briefing_questions));
        setClientBriefingData(getSafeObject(client.briefing_data));

        const parsedExtras = normalizeExtrasData(client.extras);
        setExtras(parsedExtras.items);
        setExtrasConfig(parsedExtras.config);
        setExtrasUnlocked(client.extras_unlocked || false);
        setBriefingEnabled(client.briefing_enabled !== false);
        setExtrasEnabled(client.extras_enabled !== false);

        setHasVideo(client.has_video !== false);
        setHasPhotos(client.has_photos === true);
        setPhotoAlbum(normalizePhotoAlbum(client.photo_album));
        setClientFavoritePhotos(getSafeArray(client.favorite_photos).map(String));
        setOnlyFavoritesFilter(false);
        setPhotosDownloadUrl(normalizeR2PublicUrl(client.photos_download_url || ""));
        setBatchUploadingCategory(null);
        setBulkPasteCategory(null);
        setBulkUrlsText("");
        setOptimizingAlbum(false);
        setOptimizeProgress({ current: 0, total: 0, percent: 0 });
        setExpandedAdminCategories({ original: false, edited: false });

        setEditingExtraIndex(null);
        setNewExtra({ title: "", thumb: "", video_url: "", duration: "" });
    };

    const resetForm = () => {
        setFormData({
            name: "", username: "", password: "", project_name: "", status: "Contrato",
            video_url: "", video_cover: "", download_url: "", contract_url: ""
        });
        setBriefingQuestions([]);
        setClientBriefingData(null);
        setExtras([]);
        setExtrasConfig({ ...DEFAULT_EXTRAS_CONFIG });
        setExtrasUnlocked(false);
        setBriefingEnabled(true);
        setExtrasEnabled(true);

        setHasVideo(true);
        setHasPhotos(false);
        setPhotoAlbum([]);
        setClientFavoritePhotos([]);
        setOnlyFavoritesFilter(false);
        setPhotosDownloadUrl("");
        setBatchUploadingCategory(null);
        setBulkUrlsText("");
        setBulkPasteCategory(null);
        setOptimizingAlbum(false);
        setOptimizeProgress({ current: 0, total: 0, percent: 0 });
        setExpandedAdminCategories({ original: false, edited: false });

        setEditingExtraIndex(null);
        setNewExtra({ title: "", thumb: "", video_url: "", duration: "" });
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!formData.username || !formData.password) {
            alert("Preencha usuário e senha de acesso do cliente.");
            return;
        }

        const normalizedFormData = {
            ...formData,
            video_url: normalizeR2PublicUrl(formData.video_url),
            video_cover: normalizeR2PublicUrl(formData.video_cover),
            download_url: normalizeR2PublicUrl(formData.download_url),
        };

        const payload = { 
            ...normalizedFormData, 
            briefing_questions: briefingQuestions,
            briefing_enabled: briefingEnabled,
            extras_enabled: extrasEnabled,
            extras: buildExtrasPayload(extrasConfig, extras),
            extras_unlocked: extrasUnlocked,
            has_video: hasVideo,
            has_photos: hasPhotos,
            photo_album: photoAlbum,
            photos_download_url: normalizeR2PublicUrl(photosDownloadUrl)
        };

        if (editingClient) {
            const { error } = await supabase
                .from("clients")
                .update(payload)
                .eq("id", editingClient.id);

            if (!error) {
                setEditingClient(null);
                fetchClients();
                alert("Cliente atualizado com sucesso!");
            } else {
                alert("Erro ao atualizar cliente: " + error.message);
            }
        } else {
            const { error } = await supabase
                .from("clients")
                .insert([payload]);

            if (!error) {
                setIsCreating(false);
                fetchClients();
                alert("Cliente cadastrado com sucesso!");
            } else {
                alert("Erro ao cadastrar cliente: " + error.message);
            }
        }
        resetForm();
    };

    // Gera e envia miniatura (~720px) + prévia de tela cheia (~2048px) em WebP com cache longo
    const uploadOptimizedVariants = async (
        source: Blob,
        category: PhotoCategory,
        baseName: string
    ): Promise<{ thumbUrl?: string; previewUrl?: string }> => {
        const folder = category === "edited" ? "editadas" : "originais";
        const { thumb, preview } = await generateOptimizedVariants(source);

        const thumbPath = `album/thumbs/${folder}/${baseName}.${thumb.ext}`;
        const previewPath = `album/previews/${folder}/${baseName}.${preview.ext}`;

        const [thumbResult, previewResult] = await Promise.all([
            supabase.storage.from("images").upload(thumbPath, thumb.blob, {
                cacheControl: "31536000",
                contentType: thumb.contentType,
            }),
            supabase.storage.from("images").upload(previewPath, preview.blob, {
                cacheControl: "31536000",
                contentType: preview.contentType,
            }),
        ]);

        const urls: { thumbUrl?: string; previewUrl?: string } = {};
        if (!thumbResult.error) {
            urls.thumbUrl = supabase.storage.from("images").getPublicUrl(thumbPath).data.publicUrl;
        } else {
            console.error("Erro ao subir miniatura WebP:", thumbResult.error);
        }

        if (!previewResult.error) {
            urls.previewUrl = supabase.storage.from("images").getPublicUrl(previewPath).data.publicUrl;
        } else {
            console.error("Erro ao subir prévia WebP:", previewResult.error);
        }

        return urls;
    };

    // Handlers do Álbum de Fotos em Lote (Originais e Editadas separadamente)
    const handleBatchPhotoUpload = async (
        e: React.ChangeEvent<HTMLInputElement>,
        category: PhotoCategory
    ) => {
        if (!e.target.files || e.target.files.length === 0) return;

        const filesArray = Array.from(e.target.files);
        const folder = category === "edited" ? "editadas" : "originais";
        const categoryLabel = category === "edited" ? "editada(s)" : "original(is)";

        setBatchUploadingCategory(category);
        setBatchProgress({ current: 0, total: filesArray.length, percent: 0 });

        const newUploadedPhotos: PhotoItem[] = [];
        let failedCount = 0;

        try {
            for (let i = 0; i < filesArray.length; i++) {
                const file = filesArray[i];
                const fileExt = file.name.split('.').pop() || "jpg";
                const baseName = `${Math.random().toString(36).substring(2, 12)}_${Date.now()}`;
                const fileName = `album/${folder}/${baseName}.${fileExt}`;

                try {
                    const { error: uploadError } = await supabase.storage
                        .from("images")
                        .upload(fileName, file, {
                            cacheControl: "31536000",
                            contentType: file.type || "image/jpeg",
                        });

                    if (uploadError) {
                        failedCount++;
                        console.error("Erro ao subir foto:", file.name, uploadError);
                    } else {
                        const { data } = supabase.storage.from("images").getPublicUrl(fileName);
                        let variantUrls: { thumbUrl?: string; previewUrl?: string } = {};

                        try {
                            variantUrls = await uploadOptimizedVariants(file, category, baseName);
                        } catch (optErr) {
                            console.warn("Falha ao gerar variantes WebP para:", file.name, optErr);
                        }

                        newUploadedPhotos.push({
                            id: `photo-${category}-${Date.now()}-${i}-${Math.random().toString(36).substring(2, 6)}`,
                            url: data.publicUrl,
                            ...variantUrls,
                            title: file.name.replace(/\.[^/.]+$/, ""),
                            category
                        });
                    }
                } catch (err) {
                    failedCount++;
                    console.error("Exceção no upload:", err);
                }

                const currentCount = i + 1;
                setBatchProgress({
                    current: currentCount,
                    total: filesArray.length,
                    percent: Math.round((currentCount / filesArray.length) * 100)
                });
            }

            if (newUploadedPhotos.length > 0) {
                setPhotoAlbum(prev => [...prev, ...newUploadedPhotos]);
            }

            if (failedCount > 0) {
                alert(`${newUploadedPhotos.length} foto(s) ${categoryLabel} enviada(s) com sucesso. ${failedCount} arquivo(s) falhou(aram).`);
            } else {
                alert(`${newUploadedPhotos.length} foto(s) ${categoryLabel} enviada(s) e otimizada(s) em WebP com sucesso!`);
            }
        } finally {
            setBatchUploadingCategory(null);
            e.target.value = "";
        }
    };

    const handleOptimizeExistingAlbum = async () => {
        const targetIndices = photoAlbum
            .map((p, idx) => (!isPhotoOptimized(p) ? idx : -1))
            .filter(idx => idx !== -1);

        if (targetIndices.length === 0) {
            alert("Todas as fotos deste álbum já possuem versões WebP leves geradas!");
            return;
        }

        if (
            !confirm(
                `Deseja gerar versões WebP leves (miniatura + prévia de tela cheia) para ${targetIndices.length} foto(s)? Os arquivos originais em alta resolução serão mantidos intactos para download.`
            )
        ) {
            return;
        }

        setOptimizingAlbum(true);
        setOptimizeProgress({ current: 0, total: targetIndices.length, percent: 0 });

        const workingAlbum = [...photoAlbum];
        let optimizedCount = 0;
        let failedCount = 0;

        try {
            for (let step = 0; step < targetIndices.length; step++) {
                const idx = targetIndices[step];
                const photo = workingAlbum[idx];

                try {
                    const response = await fetch(photo.url);
                    if (!response.ok) {
                        throw new Error(`HTTP ${response.status}`);
                    }
                    const sourceBlob = await response.blob();
                    const baseName = `opt_${Math.random().toString(36).substring(2, 10)}_${Date.now()}`;
                    const variantUrls = await uploadOptimizedVariants(sourceBlob, photo.category, baseName);

                    if (variantUrls.thumbUrl && variantUrls.previewUrl) {
                        workingAlbum[idx] = {
                            ...photo,
                            thumbUrl: variantUrls.thumbUrl,
                            previewUrl: variantUrls.previewUrl,
                        };
                        optimizedCount++;
                        setPhotoAlbum([...workingAlbum]);

                        if (editingClient && optimizedCount % 10 === 0) {
                            await supabase
                                .from("clients")
                                .update({ photo_album: workingAlbum })
                                .eq("id", editingClient.id);
                        }
                    } else {
                        failedCount++;
                    }
                } catch (err) {
                    failedCount++;
                    console.error("Erro ao otimizar foto existente:", photo.title, err);
                }

                const currentCount = step + 1;
                setOptimizeProgress({
                    current: currentCount,
                    total: targetIndices.length,
                    percent: Math.round((currentCount / targetIndices.length) * 100),
                });
            }

            if (editingClient && optimizedCount > 0) {
                const { error } = await supabase
                    .from("clients")
                    .update({ photo_album: workingAlbum })
                    .eq("id", editingClient.id);

                if (error) {
                    alert("Fotos otimizadas localmente, mas houve erro ao salvar no banco: " + error.message);
                } else {
                    await fetchClients();
                }
            }

            if (failedCount > 0) {
                alert(`${optimizedCount} foto(s) otimizada(s) em WebP. ${failedCount} falhou(aram) — clique novamente para tentar as restantes.`);
            } else {
                alert(`${optimizedCount} foto(s) otimizada(s) em WebP e salvas com sucesso!`);
            }
        } finally {
            setOptimizingAlbum(false);
        }
    };

    const handleBulkUrlAdd = (category: PhotoCategory) => {
        if (!bulkUrlsText.trim()) return;
        const hadPrivateR2 = isPrivateR2Url(bulkUrlsText);
        const urls = bulkUrlsText
            .split(/[\n,]+/)
            .map(u => normalizeR2PublicUrl(u))
            .filter(u => u.length > 5 && (u.startsWith("http://") || u.startsWith("https://")));

        if (hadPrivateR2) {
            setR2ConvertedNotice(true);
            window.setTimeout(() => setR2ConvertedNotice(false), 3200);
        }

        if (urls.length === 0) {
            alert("Nenhuma URL válida encontrada. Verifique se começam com http:// ou https://");
            return;
        }

        const categoryLabel = category === "edited" ? "editada(s)" : "original(is)";
        const newPhotos: PhotoItem[] = urls.map((url, idx) => ({
            id: `photo-${category}-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 6)}`,
            url,
            title: url.split("/").pop()?.split("?")[0] || `Foto ${idx + 1}`,
            category
        }));

        setPhotoAlbum(prev => [...prev, ...newPhotos]);
        setBulkUrlsText("");
        setBulkPasteCategory(null);
        alert(`${newPhotos.length} foto(s) ${categoryLabel} adicionada(s) ao álbum!`);
    };

    const handleTogglePhotoCategory = (id: string) => {
        setPhotoAlbum(prev =>
            prev.map(p =>
                p.id === id
                    ? { ...p, category: p.category === "edited" ? "original" : "edited" }
                    : p
            )
        );
    };

    const handleRemovePhoto = (id: string) => {
        setPhotoAlbum(prev => prev.filter(p => p.id !== id));
    };

    const handleClearCategory = (category: PhotoCategory) => {
        const label = category === "edited" ? "EDITADAS" : "ORIGINAIS";
        if (confirm(`Tem certeza que deseja apagar TODAS as fotos ${label} deste álbum?`)) {
            setPhotoAlbum(prev => prev.filter(p => p.category !== category));
        }
    };

    const handleClearAlbum = () => {
        if (confirm("Tem certeza que deseja apagar TODAS as fotos (originais e editadas) deste álbum?")) {
            setPhotoAlbum([]);
        }
    };

    // 4. Conteúdos Extras
    const saveExtras = async () => {
        if (!editingClient) return;
        setSavingExtras(true);
        const payloadExtras = buildExtrasPayload(extrasConfig, extras);

        const { error } = await supabase
            .from("clients")
            .update({
                extras: payloadExtras,
                extras_unlocked: extrasUnlocked,
                extras_enabled: extrasEnabled,
            })
            .eq("id", editingClient.id);

        setSavingExtras(false);
        if (!error) {
            setExtras(payloadExtras.items);
            setExtrasConfig(payloadExtras.config);
            alert("Configurações e vídeos extras salvos com sucesso!");
            fetchClients();
        } else {
            alert("Erro ao salvar extras: " + error.message);
        }
    };

    // 5. Upload de Imagens/Arquivos para o Supabase Storage
    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, field: string, bucket: string, isPortfolio = false) => {
        if (!e.target.files || e.target.files.length === 0) return;

        const file = e.target.files[0];
        const fileExt = file.name.split('.').pop();
        const fileName = `${Math.random().toString(36).substring(2, 15)}.${fileExt}`;
        const filePath = `${fileName}`;

        setUploading(true);
        setUploadField(field);

        try {
            const { error: uploadError } = await supabase.storage
                .from(bucket)
                .upload(filePath, file, { cacheControl: "31536000" });

            if (uploadError) {
                throw uploadError;
            }

            const { data } = supabase.storage.from(bucket).getPublicUrl(filePath);

            if (isPortfolio) {
                setNewPortfolioItem(prev => ({ ...prev, [field]: data.publicUrl }));
            } else if (field === "extra_thumb") {
                setNewExtra(prev => ({ ...prev, thumb: data.publicUrl }));
            } else {
                setFormData(prev => ({ ...prev, [field]: data.publicUrl }));
            }
            alert("Upload concluído com sucesso!");
        } catch (error: any) {
            alert("Erro no upload: " + error.message);
        } finally {
            setUploading(false);
            setUploadField(null);
        }
    };

    // 6. Gerenciamento do Portfólio Global (Laboratório de Cor)
    const fetchPortfolio = async () => {
        const { data } = await supabase
            .from("lab_portfolio")
            .select("*")
            .order("created_at", { ascending: false });

        if (data) setPortfolioItems(data);
    };

    const handleAddToPortfolio = async () => {
        if (!newPortfolioItem.before_img || !newPortfolioItem.after_img) {
            alert("Por favor, envie as duas imagens (Antes & Depois).");
            return;
        }

        const { error } = await supabase
            .from("lab_portfolio")
            .insert([newPortfolioItem]);

        if (!error) {
            setNewPortfolioItem({ title: "", before_img: "", after_img: "" });
            fetchPortfolio();
            alert("Cena de cor adicionada ao portfólio global!");
        } else {
            alert("Erro ao adicionar cena: " + error.message);
        }
    };

    const handleDeletePortfolio = async (id: number) => {
        if (!confirm("Tem certeza que deseja apagar esta cena da galeria global?")) return;

        const { error } = await supabase
            .from("lab_portfolio")
            .delete()
            .eq("id", id);

        if (!error) {
            fetchPortfolio();
            alert("Cena deletada!");
        } else {
            alert("Erro ao deletar cena: " + error.message);
        }
    };

    const renderPhotoCategoryBlock = (category: PhotoCategory) => {
        const isEdited = category === "edited";
        const categoryPhotos = photoAlbum.filter(p => p.category === category);
        const visiblePhotos = onlyFavoritesFilter
            ? categoryPhotos.filter(p => clientFavoritePhotos.includes(p.id))
            : categoryPhotos;
        const GRID_PREVIEW_LIMIT = 24;
        const isExpanded = expandedAdminCategories[category];
        const displayedPhotos = isExpanded
            ? visiblePhotos
            : visiblePhotos.slice(0, GRID_PREVIEW_LIMIT);
        const inputId = isEdited ? "batch-photo-upload-edited" : "batch-photo-upload-original";
        const isUploadingThis = batchUploadingCategory === category;
        const isAnyBatchUploading = batchUploadingCategory !== null || optimizingAlbum;
        const isBulkPasteOpen = bulkPasteCategory === category;

        return (
            <div
                key={category}
                className={`p-5 rounded-xl border space-y-4 ${
                    isEdited
                        ? "border-[#C9A96E]/35 bg-[#C9A96E]/[0.03]"
                        : "border-white/15 bg-black/40"
                }`}
            >
                {/* Cabeçalho da Categoria */}
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-white/5 pb-3">
                    <div>
                        <h4
                            className={`text-xs uppercase tracking-widest font-bold flex items-center gap-2 ${
                                isEdited ? "text-[#C9A96E]" : "text-white"
                            }`}
                        >
                            <span>{isEdited ? "✨ Imagens Editadas" : "📂 Imagens Originais"}</span>
                            <span
                                className={`text-[9px] font-mono px-2 py-0.5 rounded-full ${
                                    isEdited
                                        ? "bg-[#C9A96E]/20 text-[#C9A96E]"
                                        : "bg-white/10 text-white/80"
                                }`}
                            >
                                {categoryPhotos.length}
                            </span>
                        </h4>
                        <p className="text-[10px] text-white/40 mt-0.5">
                            {isEdited
                                ? "Versões tratadas e colorizadas para a aba Editadas do cliente"
                                : "Fotos originais do evento para a aba Originais do cliente"}
                        </p>
                    </div>

                    {categoryPhotos.length > 0 && (
                        <button
                            type="button"
                            disabled={isAnyBatchUploading}
                            onClick={() => handleClearCategory(category)}
                            className="text-[9px] uppercase tracking-wider px-2.5 py-1.5 rounded bg-red-500/10 text-red-400 hover:bg-red-500 hover:text-white border border-red-500/20 transition-all cursor-pointer disabled:opacity-40"
                        >
                            {isEdited ? "Limpar Editadas" : "Limpar Originais"}
                        </button>
                    )}
                </div>

                {/* Área de Upload em Lote */}
                <div
                    className={`border border-dashed p-4 rounded-xl space-y-3 text-center ${
                        isEdited
                            ? "border-[#C9A96E]/35 bg-black/50"
                            : "border-white/15 bg-black/50"
                    }`}
                >
                    <div className="flex flex-wrap items-center justify-center gap-3">
                        <div className="relative">
                            <input
                                type="file"
                                id={inputId}
                                multiple
                                accept="image/*"
                                onChange={(e) => handleBatchPhotoUpload(e, category)}
                                className="hidden"
                                disabled={isAnyBatchUploading}
                            />
                            <label
                                htmlFor={inputId}
                                className={`font-bold text-[10px] uppercase tracking-widest py-2.5 px-5 rounded-lg transition-all inline-flex items-center gap-2 ${
                                    isEdited
                                        ? "bg-[#C9A96E] hover:bg-white text-black shadow-lg shadow-[#C9A96E]/10"
                                        : "bg-white/15 hover:bg-white text-white hover:text-black border border-white/15"
                                } ${isAnyBatchUploading ? "opacity-50 cursor-wait pointer-events-none" : "cursor-pointer"}`}
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5m-13.5-9L12 3m0 0 4.5 4.5M12 3v13.5" />
                                </svg>
                                {isUploadingThis
                                    ? "Enviando Lote..."
                                    : isEdited
                                      ? "+ Subir Editadas do PC"
                                      : "+ Subir Originais do PC"}
                            </label>
                        </div>

                        <button
                            type="button"
                            onClick={() => {
                                setBulkUrlsText("");
                                setBulkPasteCategory(isBulkPasteOpen ? null : category);
                            }}
                            className="bg-white/10 hover:bg-white/20 text-white font-bold text-[10px] uppercase tracking-widest py-2.5 px-4 rounded-lg border border-white/10 transition-all inline-flex items-center gap-2 cursor-pointer"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M13.19 8.688a4.5 4.5 0 0 1 1.242 7.244l-4.5 4.5a4.5 4.5 0 0 1-6.364-6.364l1.757-1.757m13.35-.622 1.757-1.757a4.5 4.5 0 0 0-6.364-6.364l-4.5 4.5a4.5 4.5 0 0 0 1.242 7.244" />
                            </svg>
                            {isEdited ? "Colar URLs (Editadas)" : "Colar URLs (Originais)"}
                        </button>
                    </div>

                    {isUploadingThis && (
                        <div className="bg-[#080808] border border-[#C9A96E]/40 p-4 rounded-xl space-y-2 text-left animate-pulse max-w-md mx-auto mt-3">
                            <div className="flex justify-between text-[10px] uppercase tracking-widest text-[#C9A96E] font-bold">
                                <span>
                                    Processando upload ({isEdited ? "Editadas" : "Originais"})...
                                </span>
                                <span>
                                    {batchProgress.current} / {batchProgress.total} ({batchProgress.percent}%)
                                </span>
                            </div>
                            <div className="w-full h-2 bg-white/10 rounded-full overflow-hidden">
                                <div
                                    className="h-full bg-[#C9A96E] transition-all duration-300"
                                    style={{ width: `${batchProgress.percent}%` }}
                                />
                            </div>
                        </div>
                    )}
                </div>

                {/* Painel Colar URLs em Lote para esta categoria */}
                {isBulkPasteOpen && (
                    <div className="bg-black/90 border border-[#C9A96E]/40 p-5 rounded-xl space-y-4 text-left animate-fade-in">
                        <div className="flex justify-between items-center border-b border-white/10 pb-2">
                            <h4 className="text-white text-xs uppercase tracking-wider font-bold">
                                Colar Múltiplas URLs ({isEdited ? "Imagens Editadas" : "Imagens Originais"})
                            </h4>
                            <button
                                type="button"
                                onClick={() => {
                                    setBulkPasteCategory(null);
                                    setBulkUrlsText("");
                                }}
                                className="text-white/40 hover:text-white text-xs cursor-pointer"
                            >
                                ✕ Fechar
                            </button>
                        </div>
                        <p className="text-[10px] text-white/50">
                            Cole os links diretos das imagens enviadas via Cyberduck / Cloudflare R2 / CDN. Formato: um link por linha ou separados por vírgula.
                        </p>
                        <textarea
                            rows={5}
                            className="w-full bg-[#050505] border border-white/10 p-3 rounded-lg text-white text-xs font-mono focus:border-[#C9A96E] focus:outline-none"
                            placeholder={"https://pub-xxxx.r2.dev/foto-001.jpg\nhttps://pub-xxxx.r2.dev/foto-002.jpg"}
                            value={bulkUrlsText}
                            onChange={e => setBulkUrlsText(e.target.value)}
                        />
                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => {
                                    setBulkPasteCategory(null);
                                    setBulkUrlsText("");
                                }}
                                className="px-4 py-2 bg-white/5 text-white/60 text-[10px] uppercase tracking-wider rounded cursor-pointer"
                            >
                                Cancelar
                            </button>
                            <button
                                type="button"
                                onClick={() => handleBulkUrlAdd(category)}
                                className="px-4 py-2 bg-[#C9A96E] text-black text-[10px] font-bold uppercase tracking-wider rounded hover:bg-white transition-colors cursor-pointer"
                            >
                                {isEdited ? "Adicionar às Editadas" : "Adicionar às Originais"}
                            </button>
                        </div>
                    </div>
                )}

                {/* Pré-visualização em Grade desta Categoria */}
                {categoryPhotos.length === 0 ? (
                    <div className="text-center py-8 border border-dashed border-white/5 rounded-xl bg-black/20">
                        <p className="text-white/25 italic text-xs">
                            {isEdited
                                ? "Nenhuma foto editada adicionada ainda."
                                : "Nenhuma foto original adicionada ainda."}
                        </p>
                    </div>
                ) : visiblePhotos.length === 0 ? (
                    <div className="text-center py-8 border border-dashed border-white/5 rounded-xl bg-black/20">
                        <p className="text-white/25 italic text-xs">
                            {isEdited
                                ? "Nenhuma foto editada marcada como favorita pelo cliente."
                                : "Nenhuma foto original marcada como favorita pelo cliente."}
                        </p>
                    </div>
                ) : (
                    <div className="space-y-3">
                        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3 max-h-[300px] overflow-y-auto p-1 bg-black/40 border border-white/5 rounded-xl">
                            {displayedPhotos.map((photo, idx) => {
                                const isFav = clientFavoritePhotos.includes(photo.id);
                                return (
                                    <div
                                        key={photo.id}
                                        className="relative aspect-square group rounded-lg overflow-hidden border border-white/10 bg-zinc-900"
                                    >
                                        <AlbumPhotoImage
                                            photo={photo}
                                            variant="thumb"
                                            alt={photo.title || `Foto ${idx + 1}`}
                                            sizes="160px"
                                            loadPriority="lazy"
                                            className="w-full h-full object-cover"
                                        />
                                        {isFav && (
                                            <span
                                                className="absolute top-1 left-1 bg-red-500/90 text-white px-1.5 py-0.5 rounded-full text-[9px] shadow-md pointer-events-none"
                                                title="Favorita do cliente"
                                            >
                                                ❤️
                                            </span>
                                        )}
                                        <div className="absolute inset-0 bg-black/75 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity flex flex-col items-center justify-center gap-1.5 p-1">
                                            <button
                                                type="button"
                                                disabled={optimizingAlbum}
                                                onClick={() => handleTogglePhotoCategory(photo.id)}
                                                className="px-2 py-1 bg-white/15 hover:bg-[#C9A96E] hover:text-black text-white rounded text-[8px] font-bold uppercase tracking-wider transition-colors cursor-pointer disabled:opacity-40"
                                                title={isEdited ? "Mover para Originais" : "Mover para Editadas"}
                                            >
                                                {isEdited ? "→ Orig." : "→ Edit."}
                                            </button>
                                            <button
                                                type="button"
                                                disabled={optimizingAlbum}
                                                onClick={() => handleRemovePhoto(photo.id)}
                                                className="p-1.5 bg-red-500 text-white rounded-full hover:scale-110 transition-transform cursor-pointer disabled:opacity-40"
                                                title="Remover Foto"
                                            >
                                                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-3.5 h-3.5">
                                                    <path strokeLinecap="round" strokeLinejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" />
                                                </svg>
                                            </button>
                                        </div>
                                        <span className="absolute bottom-1 left-1 right-1 text-[7px] text-white bg-black/80 px-1 py-0.5 rounded truncate pointer-events-none">
                                            {photo.title || `#${idx + 1}`}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>

                        {visiblePhotos.length > GRID_PREVIEW_LIMIT && (
                            <button
                                type="button"
                                onClick={() =>
                                    setExpandedAdminCategories(prev => ({
                                        ...prev,
                                        [category]: !prev[category]
                                    }))
                                }
                                className="w-full py-2.5 text-[10px] uppercase font-bold tracking-widest text-[#C9A96E] hover:text-white bg-white/[0.03] hover:bg-white/[0.06] border border-white/10 rounded-lg transition-colors cursor-pointer"
                            >
                                {isExpanded
                                    ? `Recolher grade (mostrando ${visiblePhotos.length})`
                                    : `Mostrar todas as ${visiblePhotos.length} fotos`}
                            </button>
                        )}
                    </div>
                )}
            </div>
        );
    };

    // --- TELA DE LOGIN GLASSMORPHIC ---
    if (!isAuthenticated) {
        return (
            <main className="min-h-screen bg-[#0a0a0a] text-[#EAEAEA] font-sans flex items-center justify-center p-6 relative overflow-hidden select-none">
                
                {/* Background Film Grain Overlay */}
                <div className="fixed inset-0 pointer-events-none opacity-40 bg-grain mix-blend-overlay z-0"></div>
                
                {/* Decorative background glow */}
                <div className="absolute w-[300px] h-[300px] bg-[#C9A96E]/5 rounded-full blur-3xl -top-12 -left-12"></div>
                <div className="absolute w-[400px] h-[400px] bg-[#1A261B]/20 rounded-full blur-3xl -bottom-16 -right-16"></div>

                <div className="relative z-10 w-full max-w-[360px] bg-[#0e0e0e]/85 border border-[#C9A96E]/20 rounded-2xl p-8 backdrop-blur-md shadow-2xl animate-fade-in text-center space-y-6">
                    <div className="relative w-36 h-10 mx-auto">
                        <Image src="/logo.png" alt="Catarse" fill className="object-contain" priority />
                    </div>
                    
                    <div className="space-y-1">
                        <h1 className="font-serif italic text-xl text-white">Painel Administrativo</h1>
                        <p className="text-[10px] uppercase tracking-[3px] text-[#C9A96E]">Estúdio de Cinema</p>
                    </div>

                    <div className="space-y-4 pt-2">
                        <div className="space-y-1.5 text-left">
                            <label className="text-[9px] uppercase tracking-widest text-white/40 block ml-1">Senha Mestra</label>
                            <input
                                type="password"
                                className="w-full bg-[#050505] border border-white/10 p-3 rounded-lg text-white text-sm focus:border-[#C9A96E] focus:outline-none transition-all duration-200 text-center font-mono"
                                placeholder="••••••••"
                                value={passwordInput}
                                onChange={e => setPasswordInput(e.target.value)}
                                onKeyDown={e => e.key === "Enter" && handleAdminLogin()}
                            />
                        </div>
                        <button
                            onClick={handleAdminLogin}
                            className="w-full bg-[#C9A96E] text-black py-3 rounded-lg font-bold uppercase text-[11px] tracking-widest transition-all duration-300 hover:bg-white active:scale-[0.99] shadow-lg shadow-[#C9A96E]/10"
                        >
                            Entrar no Estúdio
                        </button>
                    </div>
                </div>
            </main>
        );
    }

    // --- PAINEL GERAL REDESENHADO (GLASSMORPHISM & RESPONSIVO) ---
    return (
        <div className="min-h-screen bg-[#0a0a0a] text-[#EAEAEA] font-sans flex flex-col overflow-hidden relative">
            
            {/* Background Film Grain Overlay */}
            <div className="fixed inset-0 pointer-events-none opacity-40 bg-grain mix-blend-overlay z-0"></div>

            {/* NOTIFICAÇÃO DE CONVERSÃO AUTOMÁTICA R2 */}
            {r2ConvertedNotice && (
                <div className="fixed bottom-6 right-6 z-50 bg-emerald-500 text-black font-bold text-xs px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2">
                    <span>✓ Link privado do Cyberduck convertido automaticamente para link público R2</span>
                </div>
            )}

            {/* HEADER GERAL */}
            <header className="bg-black/90 border-b border-white/5 p-4 md:p-6 flex flex-col md:flex-row justify-between items-center sticky top-0 z-50 gap-4 relative z-10 backdrop-blur-md">
                <div className="flex items-center gap-4 w-full md:w-auto justify-between md:justify-start">
                    <div className="flex items-center gap-3">
                        <div className="w-24 relative h-6 md:w-28 md:h-8">
                            <Image src="/logo.png" alt="Logo" fill className="object-contain" />
                        </div>
                        <span className="text-[9px] uppercase tracking-[2px] text-[#C9A96E] border-l border-white/10 pl-3 select-none">Admin</span>
                    </div>
                    <button
                        onClick={() => {
                            setIsAuthenticated(false);
                            setPasswordInput("");
                        }}
                        className="md:hidden flex items-center gap-2 px-3 py-1.5 rounded-full border border-white/10 text-white/50 text-[9px] uppercase tracking-wider hover:text-white"
                    >
                        Sair
                    </button>
                </div>

                {/* NAVEGAÇÃO DOS MENUS */}
                <div className="flex gap-1 bg-white/5 p-1 rounded-lg border border-white/5 w-full md:w-auto overflow-x-auto">
                    <button
                        onClick={() => { setActiveTab('clients'); resetForm(); }}
                        className={`flex-1 md:flex-none text-[9px] md:text-xs uppercase font-bold tracking-widest px-4 py-2.5 rounded-md transition-all duration-300 ${activeTab === 'clients' ? 'bg-[#C9A96E] text-black shadow-md' : 'text-white/60 hover:text-white hover:bg-white/5'}`}
                    >
                        Clientes
                    </button>
                    <button
                        onClick={() => { setActiveTab('portfolio'); resetForm(); }}
                        className={`flex-1 md:flex-none text-[9px] md:text-xs uppercase font-bold tracking-widest px-4 py-2.5 rounded-md transition-all duration-300 ${activeTab === 'portfolio' ? 'bg-[#C9A96E] text-black shadow-md' : 'text-white/60 hover:text-white hover:bg-white/5'}`}
                    >
                        Portfólio Lab
                    </button>
                    <button
                        onClick={() => { setActiveTab('settings'); resetForm(); }}
                        className={`flex-1 md:flex-none text-[9px] md:text-xs uppercase font-bold tracking-widest px-4 py-2.5 rounded-md transition-all duration-300 ${activeTab === 'settings' ? 'bg-[#C9A96E] text-black shadow-md' : 'text-white/60 hover:text-white hover:bg-white/5'}`}
                    >
                        Segurança
                    </button>
                </div>

                <div className="hidden md:flex items-center gap-4">
                    {activeTab === 'clients' && !isCreating && !editingClient && (
                        <button
                            onClick={() => { setIsCreating(true); setEditingClient(null); resetForm(); }}
                            className="bg-[#C9A96E] text-black px-4 py-2 text-[10px] font-bold uppercase tracking-widest rounded hover:bg-white transition-colors"
                        >
                            + Novo Cliente
                        </button>
                    )}
                    <button
                        onClick={() => {
                            setIsAuthenticated(false);
                            setPasswordInput("");
                        }}
                        className="flex items-center gap-2 px-4 py-2 rounded-full border border-white/10 text-white/50 text-[10px] uppercase tracking-widest hover:border-[#C9A96E]/50 hover:text-white transition-all"
                    >
                        Sair
                    </button>
                </div>
            </header>

            {/* ÁREA DE CONTEÚDO PRINCIPAL */}
            <div className="flex-1 flex flex-col md:flex-row overflow-hidden relative z-10">

                {/* ==================== ABA 1: GERENCIAR CLIENTES ==================== */}
                {activeTab === 'clients' && (
                    <>
                        {/* LISTA LATERAL (Oculta no celular se estiver editando) */}
                        <aside className={`${(editingClient || isCreating) ? 'hidden md:block' : 'block'} w-full md:w-1/3 border-r border-white/5 overflow-y-auto bg-black/10 flex flex-col`}>
                            <div className="p-4 border-b border-white/5 bg-black/20 flex md:hidden items-center justify-between">
                                <span className="text-[10px] uppercase tracking-widest text-white/40">Projetos Ativos ({clients.length})</span>
                                <button
                                    onClick={() => { setIsCreating(true); setEditingClient(null); resetForm(); }}
                                    className="bg-[#C9A96E] text-black px-3 py-1.5 text-[9px] font-bold uppercase tracking-widest rounded"
                                >
                                    + Novo
                                </button>
                            </div>
                            
                            <div className="flex-1 divide-y divide-white/5">
                                {clients.map(client => (
                                    <div
                                        key={client.id}
                                        onClick={() => startEdit(client)}
                                        className={`p-6 cursor-pointer hover:bg-white/[0.02] transition-all duration-300 relative ${editingClient?.id === client.id ? 'bg-[#C9A96E]/5 border-l-2 border-[#C9A96E]' : ''}`}
                                    >
                                        <div className="flex justify-between items-start mb-2">
                                            <h3 className="font-serif italic text-lg text-white group-hover:text-[#C9A96E]">{client.project_name}</h3>
                                            <span className={`text-[9px] font-bold uppercase px-2 py-0.5 rounded tracking-wider ${client.status === 'Finalizado' ? 'bg-[#C9A96E] text-black' : 'bg-white/10 text-white/60'}`}>
                                                {client.status}
                                            </span>
                                        </div>
                                        <p className="text-xs text-white/50">{client.name}</p>
                                        {(() => {
                                            const normalizedAlbum = normalizePhotoAlbum(client.photo_album);
                                            const albumStats = getPhotoAlbumStats(normalizedAlbum);
                                            const clientFavIds = getSafeArray(client.favorite_photos).map(String);
                                            const validFavCount = normalizedAlbum.filter(p => clientFavIds.includes(p.id)).length;

                                            return (
                                                <div className="flex flex-wrap items-center gap-2 mt-2">
                                                    {client.has_video !== false && (
                                                        <span className="text-[8px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-white/5 text-white/70 border border-white/5">🎬 Filme</span>
                                                    )}
                                                    {(client.has_photos === true || albumStats.total > 0) && (
                                                        <span className="text-[8px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#C9A96E]/10 text-[#C9A96E] border border-[#C9A96E]/20">
                                                            {albumStats.total > 0
                                                                ? `📷 ${albumStats.originals} orig. · ${albumStats.edited} edit.`
                                                                : "📷 Fotos (0)"}
                                                        </span>
                                                    )}
                                                    {validFavCount > 0 && (
                                                        <span className="text-[8px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-red-500/10 text-red-400 border border-red-500/20">
                                                            ❤️ {validFavCount}
                                                        </span>
                                                    )}
                                                </div>
                                            );
                                        })()}
                                        <div className="flex gap-4 mt-3 pt-2 border-t border-white/[0.02] text-[10px]">
                                            <p className="text-[#C9A96E]/80 font-mono">User: {client.username}</p>
                                            <p className="text-white/30 font-mono">Pass: {client.password}</p>
                                        </div>
                                    </div>
                                ))}
                                {clients.length === 0 && (
                                    <div className="text-center py-20 text-white/20 italic text-xs">
                                        Nenhum cliente cadastrado.
                                    </div>
                                )}
                            </div>
                        </aside>

                        {/* FORMULÁRIO DE EDIÇÃO / CRIAÇÃO */}
                        <main className={`${(!editingClient && !isCreating) ? 'hidden md:flex' : 'flex'} flex-1 p-4 md:p-8 overflow-y-auto flex-col`}>
                            {(editingClient || isCreating) ? (
                                <div className="max-w-2xl w-full mx-auto space-y-8 animate-fade-in pb-16">
                                    
                                    {/* Cabeçalho do Formulário */}
                                    <div className="flex items-center justify-between border-b border-white/5 pb-4 gap-4">
                                        <div className="flex items-center gap-3">
                                            <button
                                                type="button"
                                                onClick={() => { setEditingClient(null); setIsCreating(false); resetForm(); }}
                                                className="flex items-center gap-1 text-[10px] uppercase tracking-widest text-[#C9A96E] hover:text-white border border-[#C9A96E]/20 hover:border-white px-2.5 py-1 rounded-md transition-all"
                                            >
                                                ← Voltar
                                            </button>
                                            <h2 className="text-xl md:text-2xl font-serif text-[#C9A96E] italic">
                                                {isCreating ? "Novo Trabalho" : `Editar Trabalho`}
                                            </h2>
                                        </div>
                                        <span className="text-[10px] uppercase tracking-widest text-white/30 hidden sm:inline">
                                            {isCreating ? "Cadastro" : "Identificador: " + String(editingClient.id).substring(0, 8)}
                                        </span>
                                    </div>

                                    {/* FORMULÁRIO PRINCIPAL */}
                                    <form onSubmit={handleSubmit} className="space-y-6">
                                        
                                        {/* SESSÃO 1: DADOS BÁSICOS & ENTREGÁVEIS */}
                                        <div className="bg-[#0e0e0e]/80 border border-white/5 rounded-xl p-6 space-y-4">
                                            <h3 className="text-white text-xs uppercase tracking-widest border-b border-white/5 pb-2">1. Dados Básicos do Projeto</h3>
                                            
                                            <div className="space-y-1.5">
                                                <label className="text-[10px] uppercase tracking-wider text-white/40 block ml-1">Nome do Cliente / Casal (Exibição)</label>
                                                <input className="w-full bg-[#050505] border border-white/10 p-3 rounded-lg text-white text-sm focus:border-[#C9A96E] focus:outline-none transition-all duration-200" value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })} placeholder="Ex: Julia & Leonardo" required />
                                            </div>

                                            <div className="space-y-1.5">
                                                <label className="text-[10px] uppercase tracking-wider text-white/40 block ml-1">Título do Projeto / Filme / Álbum</label>
                                                <input className="w-full bg-[#050505] border border-white/10 p-3 rounded-lg text-white text-sm focus:border-[#C9A96E] focus:outline-none transition-all duration-200" value={formData.project_name} onChange={e => setFormData({ ...formData, project_name: e.target.value })} placeholder="Ex: O Som do Silêncio" required />
                                            </div>

                                            <div className="space-y-1.5">
                                                <label className="text-[10px] uppercase tracking-wider text-white/40 block ml-1">Etapa de Produção</label>
                                                <select className="w-full bg-[#050505] border border-white/10 p-3 rounded-lg text-white text-sm focus:border-[#C9A96E] focus:outline-none transition-all duration-200" value={formData.status} onChange={e => setFormData({ ...formData, status: e.target.value })}>
                                                    <option value="Contrato">Contrato Fechado</option>
                                                    <option value="Captura">Em Captura (Filmagem / Cobertura)</option>
                                                    <option value="Montagem">Em Montagem (Edição / Curadoria)</option>
                                                    <option value="Color Grading">Em Color Grading (Tratamento de Cor)</option>
                                                    <option value="Finalizado">Finalizado / Pronto para Entrega</option>
                                                </select>
                                            </div>

                                            {/* Toggles de Entregáveis (Vídeo e Fotos) */}
                                            <div className="space-y-2 border-t border-white/5 pt-4 mt-2">
                                                <label className="text-[10px] uppercase tracking-widest text-[#C9A96E] block font-bold">Tipo de Entrega / Mídias Habilitadas</label>
                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                                    <div className="flex items-center justify-between p-3.5 bg-black/40 rounded-xl border border-white/5">
                                                        <div className="space-y-0.5">
                                                            <span className="text-[10px] uppercase tracking-wider text-white/80 block font-bold flex items-center gap-1.5">🎬 Filmes (Vídeos)</span>
                                                            <span className="text-[8px] text-white/30 block">Habilita player e transmissão 4K</span>
                                                        </div>
                                                        <label className="relative flex items-center cursor-pointer select-none">
                                                            <input type="checkbox" checked={hasVideo} onChange={e => setHasVideo(e.target.checked)} className="hidden" />
                                                            <div className={`w-9 h-5 rounded-full transition-colors ${hasVideo ? 'bg-[#C9A96E]' : 'bg-white/10'}`}>
                                                                <div className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-all ${hasVideo ? 'left-[18px]' : 'left-0.5'}`} />
                                                            </div>
                                                        </label>
                                                    </div>

                                                    <div className="flex items-center justify-between p-3.5 bg-black/40 rounded-xl border border-white/5">
                                                        <div className="space-y-0.5">
                                                            <span className="text-[10px] uppercase tracking-wider text-white/80 block font-bold flex items-center gap-1.5">📷 Álbum de Fotos</span>
                                                            <span className="text-[8px] text-white/30 block">Habilita galeria fotográfica de alta res</span>
                                                        </div>
                                                        <label className="relative flex items-center cursor-pointer select-none">
                                                            <input type="checkbox" checked={hasPhotos} onChange={e => setHasPhotos(e.target.checked)} className="hidden" />
                                                            <div className={`w-9 h-5 rounded-full transition-colors ${hasPhotos ? 'bg-[#C9A96E]' : 'bg-white/10'}`}>
                                                                <div className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-all ${hasPhotos ? 'left-[18px]' : 'left-0.5'}`} />
                                                            </div>
                                                        </label>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Ativação / Desativação do Briefing e Fragmentos Ocultos */}
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-white/5 pt-4">
                                                <div className="flex items-center justify-between p-3.5 bg-black/40 rounded-xl border border-white/5">
                                                    <div className="space-y-0.5">
                                                        <span className="text-[10px] uppercase tracking-wider text-white/50 block font-bold">Briefing Habilitado</span>
                                                        <span className="text-[8px] text-white/30 block">Exibe botão de roteiro</span>
                                                    </div>
                                                    <label className="relative flex items-center cursor-pointer select-none">
                                                        <input type="checkbox" checked={briefingEnabled} onChange={e => setBriefingEnabled(e.target.checked)} className="hidden" />
                                                        <div className={`w-9 h-5 rounded-full transition-colors ${briefingEnabled ? 'bg-[#C9A96E]' : 'bg-white/10'}`}>
                                                            <div className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-all ${briefingEnabled ? 'left-[18px]' : 'left-0.5'}`} />
                                                        </div>
                                                    </label>
                                                </div>

                                                <div className="flex items-center justify-between p-3.5 bg-black/40 rounded-xl border border-white/5">
                                                    <div className="space-y-0.5">
                                                        <span className="text-[10px] uppercase tracking-wider text-white/50 block font-bold">Extras Habilitados</span>
                                                        <span className="text-[8px] text-white/30 block">Exibe botão de fragmentos</span>
                                                    </div>
                                                    <label className="relative flex items-center cursor-pointer select-none">
                                                        <input type="checkbox" checked={extrasEnabled} onChange={e => setExtrasEnabled(e.target.checked)} className="hidden" />
                                                        <div className={`w-9 h-5 rounded-full transition-colors ${extrasEnabled ? 'bg-[#C9A96E]' : 'bg-white/10'}`}>
                                                            <div className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-all ${extrasEnabled ? 'left-[18px]' : 'left-0.5'}`} />
                                                        </div>
                                                    </label>
                                                </div>
                                            </div>
                                        </div>

                                        {/* SESSÃO 2: CREDENCIAIS DE ACESSO */}
                                        <div className="bg-[#0e0e0e]/80 border border-[#C9A96E]/20 rounded-xl p-6 space-y-4">
                                            <div className="flex items-center justify-between border-b border-white/5 pb-2">
                                                <h3 className="text-[#C9A96E] text-xs uppercase tracking-widest">2. Credenciais de Acesso do Cliente</h3>
                                                <span className="text-[9px] uppercase tracking-wider text-white/30 font-light">Será usado para fazer login</span>
                                            </div>
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                                <div className="space-y-1.5">
                                                    <label className="text-[10px] uppercase tracking-wider text-white/40 block ml-1">Usuário (Código Único)</label>
                                                    <input className="w-full bg-[#050505] border border-white/10 p-3 rounded-lg text-white text-sm focus:border-[#C9A96E] focus:outline-none transition-all duration-200" value={formData.username} onChange={e => setFormData({ ...formData, username: e.target.value })} placeholder="juliaeleonardo" required />
                                                </div>
                                                <div className="space-y-1.5">
                                                    <label className="text-[10px] uppercase tracking-wider text-white/40 block ml-1">Senha de Acesso</label>
                                                    <input className="w-full bg-[#050505] border border-white/10 p-3 rounded-lg text-white text-sm focus:border-[#C9A96E] focus:outline-none transition-all duration-200 font-mono" value={formData.password} onChange={e => setFormData({ ...formData, password: e.target.value })} placeholder="123456" required />
                                                </div>
                                            </div>
                                        </div>

                                        {/* SESSÃO 3: VÍDEOS (EXIBIDA APENAS SE HAS_VIDEO FOR VERDADEIRO) */}
                                        {hasVideo && (
                                            <div className="bg-[#0e0e0e]/80 border border-white/5 rounded-xl p-6 space-y-4">
                                                <h3 className="text-white text-xs uppercase tracking-widest border-b border-white/5 pb-2 flex items-center gap-2">
                                                    <span>🎬 3. Entregáveis de Vídeo (Filme & Estreia)</span>
                                                </h3>
                                                
                                                <div className="space-y-1.5">
                                                    <label className="text-[10px] uppercase tracking-wider text-white/40 block ml-1">Link do Filme (4K MP4 Cloudflare R2 ou Youtube)</label>
                                                    <input className="w-full bg-[#050505] border border-white/10 p-3 rounded-lg text-white text-sm focus:border-[#C9A96E] focus:outline-none transition-all duration-200" value={formData.video_url} onChange={e => setFormData({ ...formData, video_url: convertUrlField(e.target.value) })} placeholder="https://pub-xxxx.r2.dev/video-noivos.mp4" />
                                                </div>

                                                {/* COVER IMAGE UPLOADER */}
                                                <div className="space-y-2">
                                                    <label className="text-[10px] uppercase tracking-wider text-white/40 block ml-1">Capa da Estreia (Poster / Thumbnail)</label>
                                                    <div className="flex flex-col sm:flex-row gap-3">
                                                        <input className="flex-1 bg-[#050505] border border-white/10 p-3 rounded-lg text-white text-sm focus:border-[#C9A96E] focus:outline-none transition-all duration-200" value={formData.video_cover} onChange={e => setFormData({ ...formData, video_cover: convertUrlField(e.target.value) })} placeholder="https://pub-xxxx.r2.dev/thumbnail.jpg" />
                                                        <div className="relative flex items-center justify-center">
                                                            <input
                                                                type="file"
                                                                id="cover-file-upload"
                                                                accept="image/*"
                                                                onChange={(e) => handleFileUpload(e, 'video_cover', 'images')}
                                                                className="hidden"
                                                                disabled={uploading}
                                                            />
                                                            <label
                                                                htmlFor="cover-file-upload"
                                                                className={`bg-white/10 hover:bg-white/20 text-white font-bold text-[10px] uppercase tracking-widest py-3 px-4 rounded-lg cursor-pointer transition-all h-full flex items-center justify-center shrink-0 border border-white/10 ${uploading && uploadField === 'video_cover' ? 'animate-pulse opacity-50 cursor-wait' : ''}`}
                                                            >
                                                                {uploading && uploadField === 'video_cover' ? "Enviando..." : "Subir Imagem"}
                                                            </label>
                                                        </div>
                                                    </div>
                                                    {formData.video_cover && (
                                                        <div className="mt-2 w-full max-w-[200px] aspect-[16/9] relative bg-black border border-white/10 rounded-lg overflow-hidden">
                                                            <img src={formData.video_cover} className="object-cover w-full h-full" alt="Cover Preview" />
                                                        </div>
                                                    )}
                                                </div>

                                                <div className="space-y-1.5">
                                                    <label className="text-[10px] uppercase tracking-wider text-white/40 block ml-1">Link de Download (Master Original 4K)</label>
                                                    <input className="w-full bg-[#050505] border border-white/10 p-3 rounded-lg text-white text-sm focus:border-[#C9A96E] focus:outline-none transition-all duration-200" value={formData.download_url} onChange={e => setFormData({ ...formData, download_url: convertUrlField(e.target.value) })} placeholder="https://pub-xxxx.r2.dev/master-4k.mp4" />
                                                </div>
                                            </div>
                                        )}

                                        {/* SESSÃO 3.B: ÁLBUM DE FOTOGRAFIA (EXIBIDA APENAS SE HAS_PHOTOS FOR VERDADEIRO) */}
                                        {hasPhotos && (() => {
                                            const albumStats = getPhotoAlbumStats(photoAlbum);
                                            const unoptimizedCount = photoAlbum.filter(p => !isPhotoOptimized(p)).length;
                                            const validFavoriteCount = photoAlbum.filter(p =>
                                                clientFavoritePhotos.includes(p.id)
                                            ).length;

                                            return (
                                                <div className="bg-[#0e0e0e]/80 border border-[#C9A96E]/30 rounded-xl p-6 space-y-6">
                                                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center border-b border-white/5 pb-3 gap-3">
                                                        <div>
                                                            <h3 className="text-[#C9A96E] text-xs uppercase tracking-widest font-bold flex items-center gap-2">
                                                                <span>📷 Álbum de Fotografia (Originais &amp; Editadas)</span>
                                                            </h3>
                                                            <p className="text-[10px] text-white/40 mt-0.5">
                                                                {albumStats.originals} originais · {albumStats.edited} editadas no álbum
                                                            </p>
                                                        </div>

                                                        <div className="flex flex-wrap items-center gap-2">
                                                            {validFavoriteCount > 0 && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setOnlyFavoritesFilter(v => !v)}
                                                                    className={`text-[9px] uppercase tracking-wider px-2.5 py-1.5 rounded border transition-all cursor-pointer ${
                                                                        onlyFavoritesFilter
                                                                            ? "bg-red-500 text-white border-red-500 font-bold"
                                                                            : "bg-red-500/10 text-red-400 border-red-500/20 hover:bg-red-500/20"
                                                                    }`}
                                                                >
                                                                    {onlyFavoritesFilter
                                                                        ? `Mostrando Favoritas (❤️ ${validFavoriteCount})`
                                                                        : `Mostrar apenas favoritas (❤️ ${validFavoriteCount})`}
                                                                </button>
                                                            )}

                                                            {photoAlbum.length > 0 && (
                                                                <button
                                                                    type="button"
                                                                    disabled={optimizingAlbum || batchUploadingCategory !== null}
                                                                    onClick={handleClearAlbum}
                                                                    className="text-[9px] uppercase tracking-wider px-2.5 py-1.5 rounded bg-red-500/10 text-red-400 hover:bg-red-500 hover:text-white border border-red-500/20 transition-all cursor-pointer disabled:opacity-40"
                                                                >
                                                                    Limpar Tudo
                                                                </button>
                                                            )}
                                                        </div>
                                                    </div>

                                                    {/* OTIMIZADOR AUTOMÁTICO PARA FOTOS ANTIGAS */}
                                                    {unoptimizedCount > 0 ? (
                                                        <div className="bg-[#C9A96E]/5 border border-[#C9A96E]/30 rounded-xl p-4 space-y-3">
                                                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                                                <div className="space-y-0.5">
                                                                    <p className="text-xs font-bold text-[#C9A96E]">
                                                                        ⚡ {unoptimizedCount} foto(s) antiga(s) sem versão WebP leve
                                                                    </p>
                                                                    <p className="text-[10px] text-white/50">
                                                                        Gera miniaturas (~50 KB) e prévias em tela cheia (~250 KB) mantendo os originais intactos para download.
                                                                    </p>
                                                                </div>
                                                                <button
                                                                    type="button"
                                                                    disabled={optimizingAlbum || batchUploadingCategory !== null}
                                                                    onClick={handleOptimizeExistingAlbum}
                                                                    className="shrink-0 bg-[#C9A96E] hover:bg-white text-black font-bold text-[10px] uppercase tracking-widest px-4 py-2.5 rounded-lg transition-all cursor-pointer disabled:opacity-50"
                                                                >
                                                                    {optimizingAlbum
                                                                        ? "Otimizando Álbum..."
                                                                        : `⚡ Otimizar ${unoptimizedCount} foto(s) em WebP`}
                                                                </button>
                                                            </div>

                                                            {optimizingAlbum && (
                                                                <div className="bg-[#080808] border border-[#C9A96E]/40 p-3 rounded-lg space-y-2 animate-pulse">
                                                                    <div className="flex justify-between text-[10px] uppercase tracking-widest text-[#C9A96E] font-bold">
                                                                        <span>Convertendo e salvando progresso no banco...</span>
                                                                        <span>{optimizeProgress.current} / {optimizeProgress.total} ({optimizeProgress.percent}%)</span>
                                                                    </div>
                                                                    <div className="w-full h-2 bg-white/10 rounded-full overflow-hidden">
                                                                        <div
                                                                            className="h-full bg-[#C9A96E] transition-all duration-300"
                                                                            style={{ width: `${optimizeProgress.percent}%` }}
                                                                        />
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </div>
                                                    ) : photoAlbum.length > 0 && (
                                                        <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-emerald-500/5 border border-emerald-500/20 text-[10px] text-emerald-300/80 uppercase tracking-wider">
                                                            <span>✓ Todas as {photoAlbum.length} fotos já possuem versões WebP leves geradas</span>
                                                        </div>
                                                    )}

                                                    {/* UPLOAD E PRÉ-VISUALIZAÇÃO SEPARADOS: ORIGINAIS & EDITADAS */}
                                                    <div className="space-y-5">
                                                        {renderPhotoCategoryBlock("original")}
                                                        {renderPhotoCategoryBlock("edited")}
                                                    </div>

                                                    {/* LINK DE DOWNLOAD DO ÁLBUM COMPLETO (ZIP) */}
                                                    <div className="space-y-1.5 pt-2 border-t border-white/5">
                                                        <label className="text-[10px] uppercase tracking-wider text-white/40 block ml-1">Link de Download do Álbum Completo (Arquivo ZIP em alta resolução)</label>
                                                        <input
                                                            className="w-full bg-[#050505] border border-white/10 p-3 rounded-lg text-white text-sm focus:border-[#C9A96E] focus:outline-none transition-all duration-200"
                                                            value={photosDownloadUrl}
                                                            onChange={e => setPhotosDownloadUrl(convertUrlField(e.target.value))}
                                                            placeholder="https://pub-xxxx.r2.dev/album-completo-noivos.zip"
                                                        />
                                                    </div>
                                                </div>
                                            );
                                        })()}

                                        {/* CONTRATO PDF UPLOADER */}
                                        <div className="bg-[#0e0e0e]/80 border border-white/5 rounded-xl p-6 space-y-4">
                                            <h3 className="text-white text-xs uppercase tracking-widest border-b border-white/5 pb-2">4. Documentos & Contrato</h3>
                                            <div className="space-y-2">
                                                <label className="text-[10px] uppercase tracking-wider text-white/40 block ml-1">Contrato de Serviço (Arquivo PDF)</label>
                                                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                                                    <input
                                                        type="file"
                                                        id="contract-file-upload"
                                                        accept="application/pdf"
                                                        onChange={(e) => handleFileUpload(e, 'contract_url', 'contracts')}
                                                        className="hidden"
                                                        disabled={uploading}
                                                    />
                                                    <label
                                                        htmlFor="contract-file-upload"
                                                        className={`bg-white/10 hover:bg-white/20 text-white font-bold text-[10px] uppercase tracking-widest py-2.5 px-4 rounded-lg cursor-pointer transition-all border border-white/10 inline-block ${uploading && uploadField === 'contract_url' ? 'animate-pulse opacity-50 cursor-wait' : ''}`}
                                                    >
                                                        {uploading && uploadField === 'contract_url' ? "Enviando Contrato..." : "Selecionar PDF"}
                                                    </label>
                                                    {formData.contract_url && (
                                                        <a href={formData.contract_url} target="_blank" rel="noreferrer" className="text-[10px] text-[#C9A96E] hover:underline font-mono truncate max-w-xs block sm:inline-block">
                                                            ✓ Contrato Vinculado
                                                        </a>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        {/* SESSÃO 4: PERGUNTAS DO BRIEFING */}
                                        <div className="bg-[#0e0e0e]/80 border border-white/5 rounded-xl p-6 space-y-4">
                                            <div className="flex justify-between items-center border-b border-white/5 pb-2">
                                                <h3 className="text-white text-xs uppercase tracking-widest">4. Perguntas Customizadas do Briefing</h3>
                                                <button
                                                    type="button"
                                                    onClick={() => setBriefingQuestions(prev => [...prev, { title: "", question: "" }])}
                                                    className="text-[9px] font-bold uppercase tracking-widest bg-white/10 hover:bg-[#C9A96E] hover:text-black text-white px-3 py-1.5 rounded transition-all"
                                                >
                                                    + Adicionar Pergunta
                                                </button>
                                            </div>
                                            
                                            {briefingQuestions.length === 0 && (
                                                <p className="text-white/20 text-xs italic text-center py-4">Nenhuma pergunta definida para este briefing.</p>
                                            )}

                                            <div className="space-y-3">
                                                {briefingQuestions.map((q, i) => (
                                                    <div key={i} className="bg-black/40 p-4 rounded-lg border border-white/5 space-y-3 relative">
                                                        <div className="space-y-1.5">
                                                            <input
                                                                className="w-full bg-[#050505] border border-white/10 p-2 rounded text-white text-xs font-bold focus:border-[#C9A96E] focus:outline-none"
                                                                placeholder="Título da Seção (Ex: Cena 01 - Entrada da Noiva)"
                                                                value={q?.title || ""}
                                                                onChange={e => {
                                                                    const u = [...briefingQuestions];
                                                                    u[i].title = e.target.value;
                                                                    setBriefingQuestions(u);
                                                                }}
                                                            />
                                                        </div>
                                                        <div className="space-y-1.5">
                                                            <textarea
                                                                className="w-full bg-[#050505] border border-white/10 p-2 rounded text-white text-xs resize-none focus:border-[#C9A96E] focus:outline-none"
                                                                rows={2}
                                                                placeholder="Descreva a pergunta ou instrução que o cliente responderá..."
                                                                value={q?.question || ""}
                                                                onChange={e => {
                                                                    const u = [...briefingQuestions];
                                                                    u[i].question = e.target.value;
                                                                    setBriefingQuestions(u);
                                                                }}
                                                            />
                                                        </div>
                                                        <button
                                                            type="button"
                                                            onClick={() => setBriefingQuestions(prev => prev.filter((_, j) => j !== i))}
                                                            className="text-red-400 text-[9px] font-bold uppercase tracking-wider hover:text-red-300 transition-colors"
                                                        >
                                                            Remover Pergunta
                                                        </button>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>

                                        {/* RESPOSTAS DO BRIEFING ENVIADAS PELO CLIENTE */}
                                        {clientBriefingData && Object.keys(clientBriefingData).length > 0 && (
                                            <div className="bg-[#1A261B]/20 border border-[#C9A96E]/20 rounded-xl p-6 space-y-4">
                                                <h3 className="text-[#C9A96E] text-xs uppercase tracking-widest border-b border-[#C9A96E]/10 pb-2">Respostas do Cliente</h3>
                                                <div className="space-y-4">
                                                    {Object.entries(clientBriefingData).map(([key, val], i) => (
                                                        <div key={i} className="bg-black/30 p-4 rounded-lg border border-white/5 space-y-1.5">
                                                            <p className="text-[#C9A96E] text-[10px] font-bold uppercase tracking-wider">
                                                                {briefingQuestions[i]?.title || key}
                                                            </p>
                                                            <p className="text-white text-sm leading-relaxed whitespace-pre-wrap">{renderSafeValue(val)}</p>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}

                                        {/* BOTÕES DE ENVIO */}
                                        <div className="flex gap-4 pt-4 border-t border-white/5">
                                            <button
                                                type="submit"
                                                disabled={uploading || batchUploadingCategory !== null || optimizingAlbum}
                                                className="flex-1 bg-[#C9A96E] text-black py-3.5 font-bold uppercase text-xs tracking-widest rounded-lg hover:bg-white transition-all disabled:opacity-50 shadow-lg shadow-[#C9A96E]/10 cursor-pointer"
                                            >
                                                {uploading || batchUploadingCategory !== null || optimizingAlbum
                                                    ? "Aguardando Arquivo..."
                                                    : (isCreating ? "Criar Projeto" : "Salvar Projeto")}
                                            </button>
                                            
                                            {editingClient && (
                                                <button
                                                    type="button"
                                                    onClick={async () => {
                                                        if (confirm("Tem certeza absoluta que deseja deletar permanentemente este cliente e todos os seus dados?")) {
                                                            await supabase.from("clients").delete().eq("id", editingClient.id);
                                                            setEditingClient(null);
                                                            fetchClients();
                                                            alert("Projeto deletado!");
                                                        }
                                                    }}
                                                    className="px-5 py-3.5 border border-red-500/30 text-red-400 font-bold uppercase text-xs tracking-widest rounded-lg hover:bg-red-500/10 hover:border-red-500/70 transition-all cursor-pointer"
                                                >
                                                    Deletar
                                                </button>
                                            )}
                                        </div>

                                    </form>

                                    {/* SEÇÃO EXTRA: CONTEÚDOS EXTRAS PERSONALIZÁVEIS */}
                                    {extrasEnabled && (
                                        <div className="bg-[#0e0e0e]/80 border border-[#C9A96E]/25 rounded-xl p-6 space-y-6">
                                            <div className="flex justify-between items-center border-b border-white/5 pb-3 flex-wrap gap-3">
                                                <div className="space-y-0.5">
                                                    <h3 className="text-[#C9A96E] text-xs uppercase tracking-widest font-bold">
                                                        ✨ Conteúdos Extras ({extras.length})
                                                    </h3>
                                                    <p className="text-[10px] text-white/40">
                                                        Edite textos, botão de ação/valor e vídeos exibidos na aba Extras do cliente
                                                    </p>
                                                </div>
                                                <label className="flex items-center gap-3 cursor-pointer">
                                                    <span className="text-[10px] uppercase tracking-wider text-white/60">
                                                        Acesso Liberado
                                                    </span>
                                                    <input
                                                        type="checkbox"
                                                        checked={extrasUnlocked}
                                                        onChange={e => setExtrasUnlocked(e.target.checked)}
                                                        className="hidden"
                                                    />
                                                    <div
                                                        className={`relative w-10 h-5 rounded-full transition-colors ${extrasUnlocked ? 'bg-[#C9A96E]' : 'bg-white/10'}`}
                                                    >
                                                        <div className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-all ${extrasUnlocked ? 'left-5' : 'left-0.5'}`} />
                                                    </div>
                                                </label>
                                            </div>

                                            {/* 1. TEXTOS DA PÁGINA & CARD DO CLIENTE */}
                                            <div className="bg-black/35 p-4 rounded-xl border border-white/5 space-y-3">
                                                <h4 className="text-white/80 text-[10px] uppercase tracking-widest font-bold border-b border-white/5 pb-2">
                                                    1. Textos da Página de Extras
                                                </h4>
                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                    <div className="space-y-1">
                                                        <label className="text-[9px] uppercase tracking-wider text-white/40 block ml-1">
                                                            Selo Superior / Categoria
                                                        </label>
                                                        <input
                                                            className="w-full bg-[#050505] border border-white/10 p-2.5 rounded-lg text-white text-xs focus:border-[#C9A96E] focus:outline-none"
                                                            placeholder="Ex: Cenas Deletadas, Reels, Bônus..."
                                                            value={extrasConfig.badge}
                                                            onChange={e => setExtrasConfig(prev => ({ ...prev, badge: e.target.value }))}
                                                        />
                                                    </div>
                                                    <div className="space-y-1">
                                                        <label className="text-[9px] uppercase tracking-wider text-white/40 block ml-1">
                                                            Título Principal
                                                        </label>
                                                        <input
                                                            className="w-full bg-[#050505] border border-white/10 p-2.5 rounded-lg text-white text-xs focus:border-[#C9A96E] focus:outline-none"
                                                            placeholder="Ex: Fragmentos Ocultos, Versão Vertical..."
                                                            value={extrasConfig.title}
                                                            onChange={e => setExtrasConfig(prev => ({ ...prev, title: e.target.value }))}
                                                        />
                                                    </div>
                                                </div>
                                                <div className="space-y-1">
                                                    <label className="text-[9px] uppercase tracking-wider text-white/40 block ml-1">
                                                        Descrição da Página
                                                    </label>
                                                    <textarea
                                                        rows={2}
                                                        className="w-full bg-[#050505] border border-white/10 p-2.5 rounded-lg text-white text-xs resize-none focus:border-[#C9A96E] focus:outline-none"
                                                        placeholder="Descreva os vídeos extras para o cliente (ou deixe vazio para ocultar)..."
                                                        value={extrasConfig.description}
                                                        onChange={e => setExtrasConfig(prev => ({ ...prev, description: e.target.value }))}
                                                    />
                                                </div>
                                            </div>

                                            {/* 2. CONFIGURAÇÃO DO BOTÃO DE AÇÃO (VALOR / CONTATO / DESATIVAR) */}
                                            <div className="bg-black/35 p-4 rounded-xl border border-white/5 space-y-4">
                                                <div className="flex items-center justify-between gap-3 border-b border-white/5 pb-2.5">
                                                    <div className="space-y-0.5">
                                                        <h4 className="text-white/80 text-[10px] uppercase tracking-widest font-bold">
                                                            2. Botão de Ação (Valor ou Contato)
                                                        </h4>
                                                        <p className="text-[9px] text-white/35">
                                                            Desative quando os vídeos já estiverem inclusos ou não quiser exibir botão.
                                                        </p>
                                                    </div>
                                                    <label className="flex items-center gap-2.5 cursor-pointer shrink-0">
                                                        <span className="text-[9px] uppercase tracking-wider text-white/50">
                                                            {extrasConfig.ctaEnabled ? "Ativo" : "Oculto"}
                                                        </span>
                                                        <input
                                                            type="checkbox"
                                                            checked={extrasConfig.ctaEnabled}
                                                            onChange={e => setExtrasConfig(prev => ({ ...prev, ctaEnabled: e.target.checked }))}
                                                            className="hidden"
                                                        />
                                                        <div className={`relative w-10 h-5 rounded-full transition-colors ${extrasConfig.ctaEnabled ? 'bg-[#C9A96E]' : 'bg-white/10'}`}>
                                                            <div className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-all ${extrasConfig.ctaEnabled ? 'left-5' : 'left-0.5'}`} />
                                                        </div>
                                                    </label>
                                                </div>

                                                {extrasConfig.ctaEnabled && (
                                                    <div className="space-y-3">
                                                        <div className="grid grid-cols-2 gap-2">
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    setExtrasConfig(prev => ({
                                                                        ...prev,
                                                                        ctaMode: "price",
                                                                        ctaText:
                                                                            prev.ctaText === "Entrar em Contato"
                                                                                ? DEFAULT_EXTRAS_CONFIG.ctaText
                                                                                : prev.ctaText,
                                                                    }))
                                                                }
                                                                className={`py-2.5 px-3 rounded-lg border text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer ${
                                                                    extrasConfig.ctaMode === "price"
                                                                        ? "bg-[#C9A96E] text-black border-[#C9A96E]"
                                                                        : "bg-[#050505] text-white/60 border-white/10 hover:text-white"
                                                                }`}
                                                            >
                                                                💰 Botão com Valor
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    setExtrasConfig(prev => ({
                                                                        ...prev,
                                                                        ctaMode: "contact",
                                                                        ctaText:
                                                                            prev.ctaText === DEFAULT_EXTRAS_CONFIG.ctaText
                                                                                ? "Entrar em Contato"
                                                                                : prev.ctaText,
                                                                    }))
                                                                }
                                                                className={`py-2.5 px-3 rounded-lg border text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer ${
                                                                    extrasConfig.ctaMode === "contact"
                                                                        ? "bg-[#C9A96E] text-black border-[#C9A96E]"
                                                                        : "bg-[#050505] text-white/60 border-white/10 hover:text-white"
                                                                }`}
                                                            >
                                                                💬 Entrar em Contato
                                                            </button>
                                                        </div>

                                                        <div className={`grid grid-cols-1 ${extrasConfig.ctaMode === "price" ? "sm:grid-cols-2" : ""} gap-3`}>
                                                            <div className="space-y-1">
                                                                <label className="text-[9px] uppercase tracking-wider text-white/40 block ml-1">
                                                                    Texto do Botão
                                                                </label>
                                                                <input
                                                                    className="w-full bg-[#050505] border border-white/10 p-2.5 rounded-lg text-white text-xs focus:border-[#C9A96E] focus:outline-none"
                                                                    placeholder={extrasConfig.ctaMode === "contact" ? "Ex: Falar com a Catarse" : "Ex: Desbloquear Galeria Completa"}
                                                                    value={extrasConfig.ctaText}
                                                                    onChange={e => setExtrasConfig(prev => ({ ...prev, ctaText: e.target.value }))}
                                                                />
                                                            </div>

                                                            {extrasConfig.ctaMode === "price" && (
                                                                <div className="space-y-1">
                                                                    <label className="text-[9px] uppercase tracking-wider text-white/40 block ml-1">
                                                                        Valor Exibido
                                                                    </label>
                                                                    <input
                                                                        className="w-full bg-[#050505] border border-white/10 p-2.5 rounded-lg text-white text-xs focus:border-[#C9A96E] focus:outline-none"
                                                                        placeholder="Ex: R$ 97,00 (ou deixe vazio)"
                                                                        value={extrasConfig.ctaPrice}
                                                                        onChange={e => setExtrasConfig(prev => ({ ...prev, ctaPrice: e.target.value }))}
                                                                    />
                                                                </div>
                                                            )}
                                                        </div>

                                                        <div className="space-y-1">
                                                            <label className="text-[9px] uppercase tracking-wider text-white/40 block ml-1">
                                                                Link ou WhatsApp de Destino (Opcional)
                                                            </label>
                                                            <input
                                                                className="w-full bg-[#050505] border border-white/10 p-2.5 rounded-lg text-white text-xs focus:border-[#C9A96E] focus:outline-none"
                                                                placeholder="Deixe vazio para usar WhatsApp da Catarse (5522997402760) ou cole https://..."
                                                                value={extrasConfig.ctaUrl}
                                                                onChange={e => setExtrasConfig(prev => ({ ...prev, ctaUrl: e.target.value }))}
                                                            />
                                                        </div>
                                                    </div>
                                                )}
                                            </div>

                                            {/* 3. ADICIONAR OU EDITAR VÍDEO EXTRA */}
                                            <div className="bg-black/40 p-4 rounded-xl border border-white/5 space-y-3">
                                                <div className="flex items-center justify-between">
                                                    <h4 className="text-[#C9A96E] text-[10px] uppercase tracking-wider font-bold">
                                                        {editingExtraIndex !== null ? "Editando Vídeo Extra" : "3. Adicionar Novo Vídeo Extra"}
                                                    </h4>
                                                    {editingExtraIndex !== null && (
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setEditingExtraIndex(null);
                                                                setNewExtra({ title: "", thumb: "", video_url: "", duration: "" });
                                                            }}
                                                            className="text-[9px] uppercase tracking-wider text-white/50 hover:text-white cursor-pointer"
                                                        >
                                                            Cancelar Edição
                                                        </button>
                                                    )}
                                                </div>
                                                
                                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                                    <input
                                                        className="sm:col-span-2 w-full bg-[#050505] border border-white/10 p-2.5 rounded-lg text-white text-xs focus:border-[#C9A96E] focus:outline-none"
                                                        placeholder="Título (Ex: Reels Vertical, Cenas Cortadas...)"
                                                        value={newExtra.title}
                                                        onChange={e => setNewExtra(p => ({ ...p, title: e.target.value }))}
                                                    />
                                                    <input
                                                        className="w-full bg-[#050505] border border-white/10 p-2.5 rounded-lg text-white text-xs focus:border-[#C9A96E] focus:outline-none"
                                                        placeholder="Duração (Ex: 1m 20s)"
                                                        value={newExtra.duration}
                                                        onChange={e => setNewExtra(p => ({ ...p, duration: e.target.value }))}
                                                    />
                                                </div>

                                                <div className="flex flex-col sm:flex-row gap-2">
                                                    <input
                                                        className="flex-1 bg-[#050505] border border-white/10 p-2.5 rounded-lg text-white text-xs focus:border-[#C9A96E] focus:outline-none"
                                                        placeholder="URL Thumbnail / Capa (.jpg)"
                                                        value={newExtra.thumb}
                                                        onChange={e => setNewExtra(p => ({ ...p, thumb: convertUrlField(e.target.value) }))}
                                                    />
                                                    <div className="relative flex items-center justify-center">
                                                        <input
                                                            type="file"
                                                            id="extra-thumb-upload"
                                                            accept="image/*"
                                                            onChange={(e) => handleFileUpload(e, 'extra_thumb', 'images')}
                                                            className="hidden"
                                                            disabled={uploading}
                                                        />
                                                        <label
                                                            htmlFor="extra-thumb-upload"
                                                            className={`bg-white/10 hover:bg-white/20 text-white font-bold text-[10px] uppercase tracking-widest py-2.5 px-4 rounded-lg cursor-pointer transition-all flex items-center justify-center shrink-0 border border-white/10 ${uploading && uploadField === 'extra_thumb' ? 'animate-pulse opacity-50 cursor-wait' : ''}`}
                                                        >
                                                            {uploading && uploadField === 'extra_thumb' ? "Enviando..." : "Subir Capa"}
                                                        </label>
                                                    </div>
                                                </div>
                                                
                                                <input
                                                    className="w-full bg-[#050505] border border-white/10 p-2.5 rounded-lg text-white text-xs focus:border-[#C9A96E] focus:outline-none"
                                                    placeholder="URL do Vídeo (MP4 R2, Cyberduck, YouTube ou Vimeo)"
                                                    value={newExtra.video_url}
                                                    onChange={e => setNewExtra(p => ({ ...p, video_url: convertUrlField(e.target.value) }))}
                                                />
                                                
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        if (!newExtra.title.trim()) {
                                                            alert("Informe um título para o vídeo extra.");
                                                            return;
                                                        }
                                                        const cleanExtra: ExtraVideoItem = {
                                                            title: newExtra.title.trim(),
                                                            duration: newExtra.duration.trim(),
                                                            thumb: normalizeR2PublicUrl(newExtra.thumb),
                                                            video_url: normalizeR2PublicUrl(newExtra.video_url),
                                                        };
                                                        if (editingExtraIndex !== null) {
                                                            setExtras(p => { const u = [...p]; u[editingExtraIndex] = cleanExtra; return u; });
                                                            setEditingExtraIndex(null);
                                                        } else {
                                                            setExtras(p => [...p, cleanExtra]);
                                                        }
                                                        setNewExtra({ title: "", thumb: "", video_url: "", duration: "" });
                                                    }}
                                                    className="w-full bg-white/10 hover:bg-[#C9A96E] hover:text-black text-white text-[10px] font-bold uppercase tracking-widest py-2.5 rounded-lg transition-all cursor-pointer"
                                                >
                                                    {editingExtraIndex !== null ? "Atualizar Vídeo na Lista" : "+ Adicionar Vídeo à Lista"}
                                                </button>
                                            </div>

                                            {/* Lista de vídeos adicionados */}
                                            <div className="space-y-2">
                                                {extras.map((ex, i) => (
                                                    <div key={i} className={`flex items-center justify-between gap-3 p-3 rounded-lg border text-xs ${editingExtraIndex === i ? "bg-[#C9A96E]/5 border-[#C9A96E]/30" : "bg-black/30 border-white/5"}`}>
                                                        <div className="flex items-center gap-3 min-w-0">
                                                            {ex.thumb ? (
                                                                <img src={ex.thumb} alt={ex.title} className="w-10 h-12 rounded object-cover border border-white/10 shrink-0" />
                                                            ) : (
                                                                <div className="w-10 h-12 rounded bg-zinc-900 border border-white/5 flex items-center justify-center text-[9px] text-white/25 shrink-0">
                                                                    🎬
                                                                </div>
                                                            )}
                                                            <div className="flex flex-col min-w-0">
                                                                <span className="text-white font-medium truncate">{ex.title || "Sem título"}</span>
                                                                <div className="flex items-center gap-2 mt-0.5">
                                                                    {ex.duration && (
                                                                        <span className="text-[#C9A96E] text-[10px] font-mono">{ex.duration}</span>
                                                                    )}
                                                                    <span className={`text-[9px] font-mono ${ex.video_url ? "text-emerald-400/80" : "text-red-400/80"}`}>
                                                                        {ex.video_url ? "✓ Vídeo vinculado" : "Sem vídeo"}
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        </div>
                                                        <div className="flex items-center gap-3 shrink-0">
                                                            <button type="button" onClick={() => { setNewExtra(ex); setEditingExtraIndex(i); }} className="text-[#C9A96E] hover:text-white text-[10px] uppercase font-bold tracking-wider cursor-pointer">Editar</button>
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setExtras(p => p.filter((_, j) => j !== i));
                                                                    if (editingExtraIndex === i) {
                                                                        setEditingExtraIndex(null);
                                                                        setNewExtra({ title: "", thumb: "", video_url: "", duration: "" });
                                                                    }
                                                                }}
                                                                className="text-red-400 text-[10px] uppercase font-bold tracking-wider cursor-pointer"
                                                            >
                                                                Remover
                                                            </button>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>

                                            {editingClient ? (
                                                <button
                                                    type="button"
                                                    onClick={saveExtras}
                                                    disabled={savingExtras}
                                                    className="w-full bg-[#C9A96E] text-black py-3 font-bold uppercase text-[10px] tracking-widest rounded-lg hover:bg-white transition-colors disabled:opacity-50 cursor-pointer shadow-lg shadow-[#C9A96E]/5"
                                                >
                                                    {savingExtras ? "Salvando Extras..." : "Salvar Configurações de Extras"}
                                                </button>
                                            ) : (
                                                <p className="text-[10px] text-white/40 text-center italic">
                                                    Estas configurações de Extras serão salvas junto quando você clicar em &quot;Criar Projeto&quot; acima.
                                                </p>
                                            )}
                                        </div>
                                    )}

                                </div>
                            ) : (
                                <div className="h-full flex flex-col items-center justify-center text-white/20 space-y-4 text-center py-20">
                                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1} stroke="currentColor" className="w-12 h-12 text-white/10">
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z" />
                                    </svg>
                                    <div className="space-y-1">
                                        <p className="font-serif italic text-lg text-white/40">Catarse Studio</p>
                                        <p className="text-[10px] uppercase tracking-widest text-white/10">Selecione um cliente ao lado ou crie um novo projeto</p>
                                    </div>
                                </div>
                            )}
                        </main>
                    </>
                )}

                {/* ==================== ABA 2: PORTFÓLIO GLOBAL ==================== */}
                {activeTab === 'portfolio' && (
                    <main className="flex-1 p-4 md:p-8 overflow-y-auto w-full relative z-10">
                        <div className="max-w-5xl mx-auto space-y-8 pb-16 animate-fade-in">
                            <div className="border-b border-white/5 pb-4">
                                <h2 className="text-xl md:text-2xl font-serif text-[#C9A96E] italic">Portfólio Global (Showcase de Cor)</h2>
                                <p className="text-white/40 text-xs mt-1">Imagens exibidas na comparação de cor ("A Química da Cor") para todos os clientes ativos.</p>
                            </div>

                            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                                {/* Adicionar Novo Item (Formulário) */}
                                <div className="bg-[#0e0e0e]/80 p-6 rounded-xl border border-white/5 space-y-4 lg:col-span-5 lg:sticky lg:top-4">
                                    <h3 className="text-[#C9A96E] text-xs uppercase tracking-widest border-b border-white/5 pb-2">Adicionar Nova Cena</h3>

                                    <div className="space-y-1.5">
                                        <label className="text-[10px] uppercase tracking-wider text-white/40 block ml-1">Título da Cena</label>
                                        <input
                                            className="w-full bg-[#050505] border border-white/10 p-3 rounded-lg text-white text-sm focus:border-[#C9A96E] focus:outline-none"
                                            placeholder="Ex: Cena 01 - Luz de Janela"
                                            value={newPortfolioItem.title}
                                            onChange={e => setNewPortfolioItem({ ...newPortfolioItem, title: e.target.value })}
                                        />
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        {/* UPLOAD ANTES */}
                                        <div className="space-y-2">
                                            <label className="text-[10px] uppercase tracking-wider text-white/40 block ml-1">Antes (RAW)</label>
                                            <input
                                                type="file"
                                                id="portfolio-before-upload"
                                                accept="image/*"
                                                onChange={(e) => handleFileUpload(e, 'before_img', 'images', true)}
                                                className="hidden"
                                                disabled={uploading}
                                            />
                                            <label
                                                htmlFor="portfolio-before-upload"
                                                className={`w-full bg-white/10 hover:bg-white/20 text-white font-bold text-[9px] uppercase tracking-widest py-2 rounded-lg cursor-pointer transition-all border border-white/10 flex items-center justify-center shrink-0 ${uploading && uploadField === 'before_img' ? 'animate-pulse opacity-50 cursor-wait' : ''}`}
                                            >
                                                {uploading && uploadField === 'before_img' ? "Subindo..." : "Selecionar RAW"}
                                            </label>
                                            {newPortfolioItem.before_img && (
                                                <div className="aspect-[16/9] relative bg-black rounded-lg overflow-hidden border border-white/10 shadow-lg">
                                                    <img src={newPortfolioItem.before_img} className="object-cover w-full h-full" alt="Before" />
                                                </div>
                                            )}
                                        </div>

                                        {/* UPLOAD DEPOIS */}
                                        <div className="space-y-2">
                                            <label className="text-[10px] uppercase tracking-wider text-white/40 block ml-1">Depois (Graded)</label>
                                            <input
                                                type="file"
                                                id="portfolio-after-upload"
                                                accept="image/*"
                                                onChange={(e) => handleFileUpload(e, 'after_img', 'images', true)}
                                                className="hidden"
                                                disabled={uploading}
                                            />
                                            <label
                                                htmlFor="portfolio-after-upload"
                                                className={`w-full bg-white/10 hover:bg-white/20 text-white font-bold text-[9px] uppercase tracking-widest py-2 rounded-lg cursor-pointer transition-all border border-white/10 flex items-center justify-center shrink-0 ${uploading && uploadField === 'after_img' ? 'animate-pulse opacity-50 cursor-wait' : ''}`}
                                            >
                                                {uploading && uploadField === 'after_img' ? "Subindo..." : "Selecionar Grade"}
                                            </label>
                                            {newPortfolioItem.after_img && (
                                                <div className="aspect-[16/9] relative bg-black rounded-lg overflow-hidden border border-white/10 shadow-lg">
                                                    <img src={newPortfolioItem.after_img} className="object-cover w-full h-full" alt="After" />
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    <button
                                        onClick={handleAddToPortfolio}
                                        disabled={uploading}
                                        className="w-full bg-[#C9A96E] text-black py-3 rounded-lg text-xs uppercase font-bold tracking-widest hover:bg-white transition-all cursor-pointer"
                                    >
                                        Adicionar à Galeria
                                    </button>
                                </div>

                                {/* Lista de Cenas Cadastradas */}
                                <div className="space-y-4 lg:col-span-7">
                                    <h3 className="text-white text-xs uppercase tracking-widest text-white/40 mb-4">Galeria de Cenas Ativas ({portfolioItems.length})</h3>

                                    <div className="grid grid-cols-1 gap-3">
                                        {portfolioItems.map(item => (
                                            <div key={item.id} className="flex flex-col sm:flex-row gap-4 p-4 bg-[#0e0e0e]/80 border border-white/5 rounded-xl items-start sm:items-center justify-between hover:bg-white/[0.01] transition-all">
                                                <div className="space-y-0.5">
                                                    <p className="font-serif italic text-lg text-white">{item.title || "Cena sem título"}</p>
                                                    <p className="text-[10px] text-white/20 font-mono">ID do Registro: {item.id}</p>
                                                </div>
                                                
                                                <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end border-t sm:border-t-0 border-white/5 pt-3 sm:pt-0">
                                                    <div className="flex gap-2">
                                                        <div className="w-14 h-9 relative bg-zinc-900 rounded overflow-hidden border border-white/5 shadow-md">
                                                            {item.before_img && <img src={item.before_img} className="object-cover w-full h-full" alt="Before thumbnail" />}
                                                        </div>
                                                        <div className="w-14 h-9 relative bg-zinc-900 rounded overflow-hidden border border-white/5 shadow-md">
                                                            {item.after_img && <img src={item.after_img} className="object-cover w-full h-full" alt="After thumbnail" />}
                                                        </div>
                                                    </div>
                                                    <button
                                                        onClick={() => handleDeletePortfolio(item.id)}
                                                        className="w-8 h-8 flex items-center justify-center rounded-full bg-red-500/10 text-red-400 hover:bg-red-500 hover:text-white transition-all cursor-pointer"
                                                        title="Excluir Cena"
                                                    >
                                                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                                                            <path strokeLinecap="round" strokeLinejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" />
                                                        </svg>
                                                    </button>
                                                </div>
                                            </div>
                                        ))}

                                        {portfolioItems.length === 0 && (
                                            <div className="text-center py-20 border border-dashed border-white/5 rounded-xl bg-black/10">
                                                <p className="text-white/20 italic text-xs">A galeria de cor está vazia.</p>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </main>
                )}

                {/* ==================== ABA 3: CONFIGURAÇÕES DE SEGURANÇA ==================== */}
                {activeTab === 'settings' && (
                    <main className="flex-1 p-4 md:p-8 overflow-y-auto w-full relative z-10">
                        <div className="max-w-3xl mx-auto space-y-8 pb-16 animate-fade-in">
                            <div className="border-b border-white/5 pb-4">
                                <h2 className="text-xl md:text-2xl font-serif text-[#C9A96E] italic">Segurança & Configurações Globais</h2>
                                <p className="text-white/40 text-xs mt-1">Gerencie as senhas de acesso administrativo do estúdio.</p>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
                                {/* Formulário de Alteração de Senha */}
                                <div className="bg-[#0e0e0e]/80 p-6 rounded-xl border border-white/5 space-y-4">
                                    <div className="border-b border-white/5 pb-2">
                                        <h3 className="text-[#C9A96E] text-xs uppercase tracking-widest font-bold">Alterar Senha Mestra</h3>
                                        <p className="text-[10px] text-white/40">Esta senha protege o acesso a este painel administrativo</p>
                                    </div>

                                    <form onSubmit={handlePasswordChange} className="space-y-4">
                                        <div className="space-y-1.5">
                                            <label className="text-[10px] uppercase tracking-wider text-white/40 block ml-1">Senha Atual</label>
                                            <input
                                                type="password"
                                                className="w-full bg-[#050505] border border-white/10 p-3 rounded-lg text-white text-sm focus:border-[#C9A96E] focus:outline-none font-mono"
                                                placeholder="••••••••"
                                                value={passwordData.currentPassword}
                                                onChange={e => setPasswordData({ ...passwordData, currentPassword: e.target.value })}
                                                required
                                            />
                                        </div>

                                        <div className="space-y-1.5">
                                            <label className="text-[10px] uppercase tracking-wider text-white/40 block ml-1">Nova Senha</label>
                                            <input
                                                type="password"
                                                className="w-full bg-[#050505] border border-white/10 p-3 rounded-lg text-white text-sm focus:border-[#C9A96E] focus:outline-none font-mono"
                                                placeholder="Mínimo 4 caracteres"
                                                value={passwordData.newPassword}
                                                onChange={e => setPasswordData({ ...passwordData, newPassword: e.target.value })}
                                                required
                                            />
                                        </div>

                                        <div className="space-y-1.5">
                                            <label className="text-[10px] uppercase tracking-wider text-white/40 block ml-1">Confirmar Nova Senha</label>
                                            <input
                                                type="password"
                                                className="w-full bg-[#050505] border border-white/10 p-3 rounded-lg text-white text-sm focus:border-[#C9A96E] focus:outline-none font-mono"
                                                placeholder="Confirme a nova senha"
                                                value={passwordData.confirmPassword}
                                                onChange={e => setPasswordData({ ...passwordData, confirmPassword: e.target.value })}
                                                required
                                            />
                                        </div>

                                        <button
                                            type="submit"
                                            className="w-full bg-[#C9A96E] text-black py-3 rounded-lg font-bold uppercase text-[10px] tracking-widest hover:bg-white transition-all cursor-pointer shadow-lg shadow-[#C9A96E]/5"
                                        >
                                            Atualizar Senha
                                        </button>
                                    </form>
                                </div>

                                 {/* Script de Inicialização da Tabela no Supabase */}
                                <div className="bg-[#0e0e0e]/85 p-6 rounded-xl border border-[#C9A96E]/20 space-y-4">
                                    <div className="border-b border-[#C9A96E]/10 pb-2">
                                        <h3 className="text-[#C9A96E] text-xs uppercase tracking-widest font-bold">Instalação & Migração SQL</h3>
                                        <p className="text-[10px] text-white/40">Execute no SQL Editor do seu Supabase</p>
                                    </div>

                                    <p className="text-xs text-white/60 leading-relaxed text-justify">
                                        Copie o script SQL abaixo e cole no seu **Supabase SQL Editor** para habilitar o suporte a entregas de Álbum de Fotos, Seleção de Entregáveis (Vídeo vs Fotos) e Senha Mestra:
                                    </p>

                                    <pre className="w-full bg-[#050505] border border-white/10 p-3 rounded-lg text-[9px] text-[#C9A96E] font-mono whitespace-pre overflow-x-auto select-all leading-relaxed">
{`-- 1. Criar a tabela de configurações da senha mestra
create table if not exists admin_settings (
  id uuid default gen_random_uuid() primary key,
  key text unique not null,
  value text not null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

insert into admin_settings (key, value)
values ('admin_password', 'catarse2026')
on conflict (key) do nothing;

-- 2. Adicionar colunas de Fotos e Entregáveis na tabela de clientes
-- (Cada item de photo_album usa o formato { id, url, title, category: 'original' | 'edited' })
alter table clients 
add column if not exists has_video boolean default true,
add column if not exists has_photos boolean default false,
add column if not exists photo_album jsonb default '[]'::jsonb,
add column if not exists favorite_photos jsonb default '[]'::jsonb,
add column if not exists photos_download_url text;`}
                                    </pre>
                                </div>
                            </div>
                        </div>
                    </main>
                )}

            </div>
        </div>
    );
}