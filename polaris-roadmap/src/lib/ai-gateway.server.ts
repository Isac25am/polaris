// Helper server-only para chamar o Lovable AI Gateway.
// NUNCA importar de código de cliente.
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";

export function getLovableAi() {
  const key = process.env.LOVABLE_API_KEY;
  if (!key) {
    throw new Error(
      "LOVABLE_API_KEY não configurada. Habilite o Lovable AI no projeto.",
    );
  }
  return createOpenAICompatible({
    name: "lovable",
    baseURL: "https://ai.gateway.lovable.dev/v1",
    headers: {
      "Lovable-API-Key": key,
      "X-Lovable-AIG-SDK": "vercel-ai-sdk",
    },
  });
}

export const DEFAULT_MODEL = "google/gemini-3-flash-preview";
