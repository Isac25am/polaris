// Prompts e schemas compartilhados para geração de conteúdo pela IA.
// Tudo em português, com instruções para máxima fidelidade à banca.

import { z } from "zod";

export const BANCAS_GUIA: Record<string, string> = {
  ENEM_2026: `
Banca: INEP / ENEM.
Estilo: questões de múltipla escolha (5 alternativas A-E). Enunciado contextualizado, em geral começa com um texto-base (fragmento literário, gráfico, situação prática). Cobra interpretação e aplicação, raramente decoreba pura.
Alternativas: longas, com pegadinhas plausíveis (distratores que confundem quem leu rápido).
Áreas: Linguagens e Códigos, Ciências Humanas, Ciências da Natureza, Matemática, Redação dissertativa-argumentativa.
Tom: linguagem acessível e cotidiana, mas rigor conceitual no que está sendo testado.
`,
  UERJ_2027_QE1: `
Banca: UERJ (Universidade do Estado do Rio de Janeiro). Primeiro Exame de Qualificação.
Estilo: mistura de múltipla escolha (4 alternativas A-D) e questões discursivas curtas (2-3 questões). Texto-base obrigatório.
Cobra leitura literária (incluindo a obra do ano — atenção a "Ainda Estou Aqui", de Marcelo Rubens Paiva), interpretação fina, e conceitos clássicos do ensino médio.
Tom: mais formal e acadêmico que o ENEM. Enunciados objetivos.
`,
};

export function guiaDaBanca(vestibular: string): string {
  return BANCAS_GUIA[vestibular] ?? BANCAS_GUIA.ENEM_2026;
}

// Schema do cronograma semanal
export const planoSemanalSchema = z.object({
  itens: z.array(
    z.object({
      diaIndice: z.number(),
      materia: z.string(),
      topico: z.string(),
      descricao: z.string(),
      duracaoMin: z.number(),
      vestibular: z.string(),
    }),
  ),
});

export const aulaSchema = z.object({
  aulaMarkdown: z.string().min(50),
  apostilaMarkdown: z.string().min(50),
});

export const questoesSchema = z.object({
  questoes: z
    .array(
      z.object({
        enunciado: z.string().min(10),
        alternativas: z.array(
          z.object({
            letra: z.string().regex(/^[A-E]$/),
            texto: z.string().min(1),
          }),
        ).min(2).max(5),
        correta: z.string().regex(/^[A-E]$/),
        explicacao: z.string().min(10),
        dificuldade: z.enum(["facil", "media", "dificil"]),
      }),
    )
    .min(1)
    .max(15),
});

export const relatorioSchema = z.object({
  relatorioMarkdown: z.string().min(50),
});
