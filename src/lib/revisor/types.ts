// Revisor: interface única para qualquer provedor de IA que critique a peça antes da aprovação.

export type ReviewMedia = {
  key: string; // referência estável (storage://… ou https://…), usada para reaproveitar upload
  url: string; // URL que o servidor consegue baixar (signed URL curta do Storage ou https externo)
  type: "video" | "image";
  role: "midia" | "capa";
};

export type ReviewInput = {
  title: string;
  format: string; // reel | carrossel | short | story
  mode: string; // feed | trial
  caption: string;
  youtubeTitle: string | null;
  criteria: string;
  minScore: number;
  media: ReviewMedia[];
};

export type Problem = { tipo: string; descricao: string };

export type Review = {
  nota: number; // 0 a 10
  aprovado: boolean;
  problemas: Problem[];
  sugestoes: string[];
  resumo: string;
};

/** Arquivo já enviado ao provedor (por key), para não subir de novo dentro da validade. */
export type ProviderFile = { name: string; uri: string; mimeType: string; expiresAt: string };

export type ReviewResult = {
  review: Review;
  usage: Record<string, number>;
  files: Record<string, ProviderFile>;
};

export type ReviewOptions = { deadline: number; files?: Record<string, ProviderFile> };

export interface Reviewer {
  provider: string;
  model: string;
  reviewPiece(input: ReviewInput, opts: ReviewOptions): Promise<ReviewResult>;
}

export class ReviewError extends Error {
  constructor(
    message: string,
    readonly files: Record<string, ProviderFile> = {},
  ) {
    super(message);
  }
}
