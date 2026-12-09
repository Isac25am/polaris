// Server-only client for Google Gemini.
// NUNCA importe este arquivo em código de cliente.
import { GoogleGenAI, type GenerateContentResponse } from "@google/genai";

export const GEMINI_MODEL = "gemini-2.5-pro";

let cached: GoogleGenAI | null = null;

export function getGemini(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY ausente. Adicione a chave em Secrets para usar o Gemini.",
    );
  }
  if (!cached) cached = new GoogleGenAI({ apiKey });
  return cached;
}

export interface GeminiCallOptions {
  systemInstruction?: string;
  json?: boolean;
  temperature?: number;
  model?: string;
}

/** Faz uma chamada ao Gemini com fallback de parse para JSON. */
export async function callGemini(
  prompt: string,
  opts: GeminiCallOptions = {},
): Promise<string> {
  const ai = getGemini();
  const model = opts.model ?? GEMINI_MODEL;

  try {
    const res: GenerateContentResponse = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        ...(opts.systemInstruction
          ? { systemInstruction: opts.systemInstruction }
          : {}),
        ...(opts.json ? { responseMimeType: "application/json" } : {}),
        ...(opts.temperature !== undefined
          ? { temperature: opts.temperature }
          : {}),
      },
    });
    const text = res.text;
    if (!text) throw new Error("Gemini retornou resposta vazia.");
    return text;
  } catch (err) {
    console.error("[gemini] erro na chamada", err);
    throw new Error(
      err instanceof Error ? err.message : "Falha ao chamar o Gemini.",
    );
  }
}

/** Extrai JSON de uma resposta da IA, tolerante a fences e ruído. */
export function parseJson<T = unknown>(text: string): T {
  const trimmed = text.trim();
  const candidates: string[] = [trimmed];
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1];
  if (fenced) candidates.push(fenced.trim());
  const f = trimmed.indexOf("{");
  const lObj = trimmed.lastIndexOf("}");
  if (f >= 0 && lObj > f) candidates.push(trimmed.slice(f, lObj + 1));
  const fa = trimmed.indexOf("[");
  const la = trimmed.lastIndexOf("]");
  if (fa >= 0 && la > fa) candidates.push(trimmed.slice(fa, la + 1));

  for (const c of candidates) {
    try {
      return JSON.parse(c) as T;
    } catch {
      // tenta próximo
    }
  }
  throw new Error("Resposta do Gemini não é um JSON válido.");
}
