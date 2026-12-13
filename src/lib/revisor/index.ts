import { GeminiReviewer } from "./gemini";
import type { Reviewer } from "./types";

export type { Reviewer } from "./types";

/** Revisor configurado no servidor. Sem GEMINI_API_KEY, null = revisor desligado (peça passa direto). */
export function getReviewer(): Reviewer | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  return key ? new GeminiReviewer(key) : null;
}

export const reviewerEnabled = () => !!process.env.GEMINI_API_KEY?.trim();
