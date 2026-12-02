import { NextRequest, NextResponse } from "next/server";
import { normalizeR2PublicUrl } from "@/app/lib/r2-url";
import {
    inferDownloadFilename,
    isDownloadProxyAllowed,
    sanitizeDownloadFilename,
} from "@/app/lib/download";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function encodeRFC5987(value: string): string {
    return encodeURIComponent(value).replace(
        /['()*!]/g,
        (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`
    );
}

function buildContentDisposition(filename: string): string {
    const asciiFallback =
        filename
            .normalize("NFKD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[^\x20-\x7E]/g, "_")
            .replace(/["\\]/g, "_")
            .trim() || "download";

    return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeRFC5987(filename)}`;
}

async function handleDownloadRequest(
    req: NextRequest,
    method: "GET" | "HEAD"
): Promise<Response> {
    const rawUrl = req.nextUrl.searchParams.get("url") || "";
    const rawFilename = req.nextUrl.searchParams.get("filename") || "";

    if (!rawUrl.trim()) {
        return NextResponse.json(
            { error: "Parâmetro 'url' é obrigatório." },
            { status: 400 }
        );
    }

    const targetUrl = normalizeR2PublicUrl(rawUrl);
    if (!isDownloadProxyAllowed(targetUrl)) {
        return NextResponse.json(
            { error: "Origem não autorizada para download." },
            { status: 403 }
        );
    }

    const upstreamHeaders = new Headers();
    upstreamHeaders.set("accept-encoding", "identity");
    const rangeHeader = req.headers.get("range");
    if (rangeHeader) {
        upstreamHeaders.set("range", rangeHeader);
    }
    const ifRangeHeader = req.headers.get("if-range");
    if (ifRangeHeader) {
        upstreamHeaders.set("if-range", ifRangeHeader);
    }

    let upstream: Response;
    try {
        upstream = await fetch(targetUrl, {
            method,
            headers: upstreamHeaders,
            cache: "no-store",
            redirect: "follow",
        });
    } catch (error) {
        console.error("[api/download] Upstream fetch error:", error);
        return NextResponse.json(
            { error: "Não foi possível conectar ao servidor de arquivos." },
            { status: 502 }
        );
    }

    if (!upstream.ok && upstream.status !== 206) {
        await upstream.body?.cancel();
        return NextResponse.json(
            { error: `Erro ao acessar o arquivo (${upstream.status}).` },
            { status: upstream.status >= 400 ? upstream.status : 502 }
        );
    }

    // If the origin already returns Content-Disposition: attachment on a full GET,
    // redirect directly so the browser downloads straight from the CDN.
    const upstreamDisposition = upstream.headers.get("content-disposition") || "";
    if (
        method === "GET" &&
        !rangeHeader &&
        /\battachment\b/i.test(upstreamDisposition)
    ) {
        await upstream.body?.cancel();
        return Response.redirect(targetUrl, 302);
    }

    const filename = sanitizeDownloadFilename(
        rawFilename || inferDownloadFilename(targetUrl),
        "catarse-arquivo.mp4"
    );

    const responseHeaders = new Headers();
    responseHeaders.set(
        "content-type",
        upstream.headers.get("content-type") || "application/octet-stream"
    );
    responseHeaders.set("content-disposition", buildContentDisposition(filename));
    responseHeaders.set(
        "accept-ranges",
        upstream.headers.get("accept-ranges") || "bytes"
    );
    responseHeaders.set("cache-control", "private, no-transform");
    responseHeaders.set("x-content-type-options", "nosniff");

    if (!upstream.headers.get("content-encoding")) {
        const contentLength = upstream.headers.get("content-length");
        if (contentLength) {
            responseHeaders.set("content-length", contentLength);
        }
    }

    for (const headerName of ["content-range", "etag", "last-modified"]) {
        const value = upstream.headers.get(headerName);
        if (value) {
            responseHeaders.set(headerName, value);
        }
    }

    return new Response(method === "HEAD" ? null : upstream.body, {
        status: upstream.status,
        headers: responseHeaders,
    });
}

export async function GET(req: NextRequest): Promise<Response> {
    return handleDownloadRequest(req, "GET");
}

export async function HEAD(req: NextRequest): Promise<Response> {
    return handleDownloadRequest(req, "HEAD");
}
