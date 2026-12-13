// Revisor com Gemini (API de desenvolvedor): vídeo com áudio pela File API, imagens inline,
// resposta JSON com schema. Docs: aistudio.google.com/api-reference/generate-content e /docs/files.

import { contentTypeFor } from "../zernio-media";
import { parseReview, REVIEW_SCHEMA } from "./parse";
import { reviewPrompt } from "./prompt";
import { ReviewError, type ProviderFile, type ReviewInput, type ReviewMedia, type ReviewOptions, type ReviewResult, type Reviewer } from "./types";

export const GEMINI_MODEL = "gemini-3.8-flash";
const API = "https://generativelanguage.googleapis.com";
const MAX_INLINE_BYTES = 7 * 1024 * 1024; // imagem maior que isso sobe pela File API (pedido inline tem teto de 20 MB)
const POLL_MS = 2000;

type FetchLike = typeof fetch;
type Part = Record<string, unknown>;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class GeminiReviewer implements Reviewer {
  provider = "gemini";
  constructor(
    private apiKey: string,
    readonly model = GEMINI_MODEL,
    private fetchImpl: FetchLike = fetch,
    private pollMs = POLL_MS,
  ) {}

  private left(deadline: number) {
    const ms = deadline - Date.now();
    if (ms <= 0) throw new Error("tempo esgotado");
    return ms;
  }

  /** Sobe um arquivo pela File API (resumable, por streaming) e espera ficar ACTIVE. */
  private async upload(m: ReviewMedia, deadline: number): Promise<ProviderFile> {
    const f = this.fetchImpl;
    const src = await f(m.url, { signal: AbortSignal.timeout(this.left(deadline)) });
    if (!src.ok || !src.body) throw new Error(`não consegui ler ${m.key.split("/").pop()} (${src.status})`);
    const size = Number(src.headers.get("content-length"));
    if (!Number.isFinite(size) || size <= 0) throw new Error(`tamanho desconhecido de ${m.key.split("/").pop()}`);
    const mimeType = contentTypeFor(m.key, src.headers.get("content-type"));

    const start = await f(`${API}/upload/v1beta/files`, {
      method: "POST",
      headers: {
        "x-goog-api-key": this.apiKey,
        "X-Goog-Upload-Protocol": "resumable",
        "X-Goog-Upload-Command": "start",
        "X-Goog-Upload-Header-Content-Length": String(size),
        "X-Goog-Upload-Header-Content-Type": mimeType,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ file: { display_name: m.key.split("/").pop() } }),
    });
    const uploadUrl = start.headers.get("x-goog-upload-url");
    if (!start.ok || !uploadUrl) {
      await src.body.cancel().catch(() => {});
      throw new Error(`Gemini recusou o upload (${start.status}): ${(await start.text()).slice(0, 200)}`);
    }
    const put = await f(uploadUrl, {
      method: "POST",
      headers: { "Content-Length": String(size), "X-Goog-Upload-Offset": "0", "X-Goog-Upload-Command": "upload, finalize" },
      body: src.body,
      duplex: "half",
      signal: AbortSignal.timeout(this.left(deadline)),
    } as RequestInit);
    if (!put.ok) throw new Error(`falhou o envio ao Gemini (${put.status}): ${(await put.text()).slice(0, 200)}`);
    let file = ((await put.json()) as { file?: { name?: string; uri?: string; state?: string; expirationTime?: string } }).file ?? {};
    if (!file.name || !file.uri) throw new Error("Gemini não devolveu o arquivo enviado");

    while (file.state && file.state !== "ACTIVE") {
      if (file.state === "FAILED") throw new Error("o Gemini não conseguiu processar o vídeo");
      if (deadline - Date.now() < this.pollMs) throw new Error("tempo esgotado esperando o Gemini processar o vídeo");
      await sleep(this.pollMs);
      const r = await f(`${API}/v1beta/${file.name}`, { headers: { "x-goog-api-key": this.apiKey } });
      if (!r.ok) throw new Error(`erro consultando o arquivo no Gemini (${r.status})`);
      file = { ...file, ...((await r.json()) as typeof file) };
    }
    const expiresAt = file.expirationTime ?? new Date(Date.now() + 47 * 3600e3).toISOString();
    return { name: file.name!, uri: file.uri!, mimeType, expiresAt };
  }

  private async inline(m: ReviewMedia, deadline: number): Promise<Part | null> {
    const r = await this.fetchImpl(m.url, { signal: AbortSignal.timeout(this.left(deadline)) });
    if (!r.ok) throw new Error(`não consegui ler ${m.key.split("/").pop()} (${r.status})`);
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > MAX_INLINE_BYTES) return null;
    return { inlineData: { mimeType: contentTypeFor(m.key, r.headers.get("content-type")), data: buf.toString("base64") } };
  }

  async reviewPiece(input: ReviewInput, opts: ReviewOptions): Promise<ReviewResult> {
    const files: Record<string, ProviderFile> = {};
    const now = Date.now();
    for (const [k, v] of Object.entries(opts.files ?? {})) if (Date.parse(v.expiresAt) - now > 3600e3) files[k] = v; // reusa se ainda vale 1h+
    try {
      const parts: Part[] = [{ text: reviewPrompt(input) }];
      let slide = 0;
      for (const m of input.media) {
        parts.push({ text: m.role === "capa" ? "Capa:" : m.type === "video" ? "Vídeo:" : `Slide ${++slide}:` });
        let part = m.type === "image" && !files[m.key] ? await this.inline(m, opts.deadline) : null;
        if (!part) {
          files[m.key] ??= await this.upload(m, opts.deadline);
          part = { fileData: { mimeType: files[m.key].mimeType, fileUri: files[m.key].uri } };
        }
        parts.push(part);
      }

      const call = (schema: boolean) =>
        this.fetchImpl(`${API}/v1beta/models/${this.model}:generateContent`, {
          method: "POST",
          headers: { "x-goog-api-key": this.apiKey, "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ role: "user", parts }],
            generationConfig: { responseMimeType: "application/json", temperature: 0.2, ...(schema ? { responseJsonSchema: REVIEW_SCHEMA } : {}) },
          }),
          signal: AbortSignal.timeout(this.left(opts.deadline)),
        });
      let res = await call(true);
      // se o campo do schema for recusado, o prompt já pede o JSON e o parser confere o formato
      if (res.status === 400 && /responseJsonSchema/i.test(await res.clone().text())) res = await call(false);
      const json = (await res.json().catch(() => ({}))) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
        usageMetadata?: Record<string, unknown>;
        error?: { message?: string };
      };
      if (!res.ok) throw new Error(`Gemini respondeu ${res.status}: ${json.error?.message ?? ""}`.trim());
      const text = (json.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
      const usage = Object.fromEntries(Object.entries(json.usageMetadata ?? {}).filter(([, v]) => typeof v === "number")) as Record<string, number>;
      return { review: parseReview(text), usage, files };
    } catch (e) {
      if (e instanceof ReviewError) throw new ReviewError(e.message, files);
      const msg = (e as Error).name === "TimeoutError" ? "tempo esgotado" : (e as Error).message;
      throw new ReviewError(msg, files);
    }
  }
}
