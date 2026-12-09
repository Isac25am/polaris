// Server Functions tipadas para integração com Google Gemini 2.5 Pro.
// Toda lógica e a GEMINI_API_KEY ficam no servidor — nunca expostas ao cliente.
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { callGemini, parseJson } from "./gemini.server";

const SYSTEM_TUTOR = `Você é Polaris Roadmap, um tutor particular de elite para vestibulares brasileiros (ENEM, Fuvest, UERJ, UNESP e outros). Use português claro, didático e fiel ao estilo da banca. Quando solicitado JSON, retorne APENAS JSON válido, sem markdown ao redor.`;

// ---------- 1) Cronograma personalizado ----------
const planoInput = z.object({
  nomeAluno: z.string().min(1).max(120),
  serieEscolar: z.string().min(1).max(60),
  vestibular: z.string().min(1).max(60),
  dataProva: z.string().min(1).max(20), // ISO yyyy-mm-dd
  horasPorSemana: z.number().min(1).max(80),
  nivelPorMateria: z.record(z.string().min(1).max(60), z.enum(["iniciante", "intermediario", "avancado"])),
  materiasDificeis: z.array(z.string().min(1).max(60)).max(20),
});

export const gerarCronogramaPersonalizado = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => planoInput.parse(input))
  .handler(async ({ data }) => {
    const prompt = `Crie um cronograma de estudos PERSONALIZADO em JSON.

ALUNO:
- Nome: ${data.nomeAluno}
- Série: ${data.serieEscolar}
- Vestibular alvo: ${data.vestibular}
- Data da prova: ${data.dataProva}
- Horas disponíveis por semana: ${data.horasPorSemana}h
- Nível por matéria: ${JSON.stringify(data.nivelPorMateria)}
- Matérias com maior dificuldade (prioridade): ${data.materiasDificeis.join(", ") || "—"}

Distribua os blocos respeitando: frequência de cobrança no vestibular, prioridade das matérias difíceis, intercalação de matérias (interleaving), e revisão espaçada.

Retorne JSON EXATO:
{
  "resumo": "string curta com a estratégia",
  "semanas": [
    {
      "semana": 1,
      "dias": [
        { "dia": "Seg", "blocos": [ { "materia": "string", "topico": "string", "duracaoMin": 60, "tipo": "estudo|revisao|exercicios" } ] }
      ]
    }
  ],
  "marcos": [ { "data": "yyyy-mm-dd", "descricao": "string" } ]
}`;
    const raw = await callGemini(prompt, { systemInstruction: SYSTEM_TUTOR, json: true, temperature: 0.4 });
    return parseJson<{ resumo: string; semanas: any[]; marcos: any[] }>(raw);
  });

// ---------- 2) Plano de revisão (repetição espaçada) ----------
const revisaoInput = z.object({
  topicos: z.array(z.object({
    materia: z.string().min(1).max(60),
    topico: z.string().min(1).max(120),
    estudadoEm: z.string().min(1).max(20), // yyyy-mm-dd
    dominio: z.enum(["baixo", "medio", "alto"]),
  })).min(1).max(50),
  diasParaProva: z.number().int().min(1).max(800),
});

export const gerarPlanoRevisao = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => revisaoInput.parse(input))
  .handler(async ({ data }) => {
    const prompt = `Gere um plano de REPETIÇÃO ESPAÇADA (curva de esquecimento de Ebbinghaus + SM-2 simplificado) em JSON.

Tópicos estudados: ${JSON.stringify(data.topicos)}
Dias até a prova: ${data.diasParaProva}

Para cada tópico, agende revisões em 1d, 3d, 7d, 21d, 45d (ajustando por nível de domínio: baixo = mais frequente). Não passe da data da prova.

Retorne JSON EXATO:
{
  "revisoes": [
    { "materia": "string", "topico": "string", "data": "yyyy-mm-dd", "duracaoMin": 25, "passada": 1 }
  ]
}`;
    const raw = await callGemini(prompt, { systemInstruction: SYSTEM_TUTOR, json: true, temperature: 0.2 });
    return parseJson<{ revisoes: any[] }>(raw);
  });

// ---------- 3) Apostila completa ----------
const apostilaInput = z.object({
  materia: z.string().min(1).max(60),
  topico: z.string().min(1).max(160),
  vestibular: z.string().min(1).max(60),
  nivel: z.enum(["iniciante", "intermediario", "avancado"]).default("intermediario"),
});

export const gerarApostila = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => apostilaInput.parse(input))
  .handler(async ({ data }) => {
    const prompt = `Gere uma APOSTILA completa em markdown sobre "${data.topico}" (${data.materia}) para o ${data.vestibular}, nível ${data.nivel}.

Estrutura obrigatória:
## 📚 Visão geral e por que cai
## 🧩 Teoria detalhada
## 🛠️ 3 exemplos resolvidos (fácil, médio, difícil)
## 🎯 Macetes e atalhos
## ✍️ 3 questões comentadas no estilo da banca
## 📝 Resumo final em 5 bullets

Use linguagem clara, fórmulas em > blockquote e negrito nos termos-chave. 1200-1800 palavras.`;
    const apostilaMarkdown = await callGemini(prompt, { systemInstruction: SYSTEM_TUTOR, temperature: 0.6 });
    return { apostilaMarkdown };
  });

// ---------- 4) Lista de exercícios ----------
const exerciciosInput = z.object({
  materia: z.string().min(1).max(60),
  topico: z.string().min(1).max(160),
  vestibular: z.string().min(1).max(60),
  quantidade: z.number().int().min(1).max(20).default(8),
  distribuicao: z.object({
    facil: z.number().int().min(0).max(20).default(3),
    media: z.number().int().min(0).max(20).default(3),
    dificil: z.number().int().min(0).max(20).default(2),
  }).default({ facil: 3, media: 3, dificil: 2 }),
});

const exerciciosOutSchema = z.object({
  exercicios: z.array(z.object({
    enunciado: z.string(),
    alternativas: z.array(z.object({ letra: z.string(), texto: z.string() })).min(2).max(5),
    correta: z.string(),
    explicacao: z.string(),
    dificuldade: z.enum(["facil", "media", "dificil"]),
  })),
});

export const gerarListaExercicios = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => exerciciosInput.parse(input))
  .handler(async ({ data }) => {
    const prompt = `Gere ${data.quantidade} exercícios de ${data.materia} sobre "${data.topico}" no estilo do ${data.vestibular}.
Distribuição: ${data.distribuicao.facil} fáceis, ${data.distribuicao.media} médios, ${data.distribuicao.dificil} difíceis.

Retorne JSON EXATO:
{ "exercicios": [ { "enunciado": "...", "alternativas": [{"letra":"A","texto":"..."}], "correta": "A", "explicacao": "...", "dificuldade": "facil|media|dificil" } ] }`;
    const raw = await callGemini(prompt, { systemInstruction: SYSTEM_TUTOR, json: true, temperature: 0.5 });
    return exerciciosOutSchema.parse(parseJson(raw));
  });

// ---------- 5) Simulado personalizado ----------
const simuladoInput = z.object({
  vestibular: z.enum(["ENEM", "Fuvest", "UERJ", "UNESP", "Outro"]),
  vestibularOutro: z.string().max(60).optional(),
  areas: z.array(z.string().min(1).max(60)).min(1).max(10),
  totalQuestoes: z.number().int().min(5).max(90).default(20),
  focoEm: z.array(z.string().min(1).max(120)).max(20).optional(),
});

export const gerarSimulado = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => simuladoInput.parse(input))
  .handler(async ({ data }) => {
    const banca = data.vestibular === "Outro" ? (data.vestibularOutro ?? "vestibular") : data.vestibular;
    const prompt = `Monte um SIMULADO com ${data.totalQuestoes} questões no estilo ${banca}.
Áreas: ${data.areas.join(", ")}.
${data.focoEm?.length ? `Foco extra em: ${data.focoEm.join(", ")}.` : ""}

Cada questão deve seguir RIGOROSAMENTE o estilo da banca (ENEM = 5 alternativas com texto-base; UERJ = 4 alternativas, mais formal; Fuvest/UNESP = enunciado conciso).

Retorne JSON EXATO:
{
  "titulo": "string",
  "banca": "string",
  "questoes": [ { "area": "string", "materia": "string", "topico": "string", "enunciado": "string", "alternativas":[{"letra":"A","texto":"..."}], "correta":"A", "explicacao":"string" } ]
}`;
    const raw = await callGemini(prompt, { systemInstruction: SYSTEM_TUTOR, json: true, temperature: 0.5 });
    return parseJson<{ titulo: string; banca: string; questoes: any[] }>(raw);
  });

// ---------- 6) Explicar conteúdo como professor particular ----------
const explicarInput = z.object({
  pergunta: z.string().min(3).max(2000),
  materia: z.string().min(1).max(60).optional(),
  nivel: z.enum(["iniciante", "intermediario", "avancado"]).default("intermediario"),
});

export const explicarConteudo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => explicarInput.parse(input))
  .handler(async ({ data }) => {
    const prompt = `Explique de forma didática, adaptada ao nível "${data.nivel}"${data.materia ? ` (matéria: ${data.materia})` : ""}:

PERGUNTA DO ALUNO:
${data.pergunta}

Use analogias do cotidiano, passo-a-passo, e finalize com "## ✅ Checagem rápida" contendo 3 perguntas para o aluno responder de cabeça. Markdown.`;
    const explicacaoMarkdown = await callGemini(prompt, { systemInstruction: SYSTEM_TUTOR, temperature: 0.7 });
    return { explicacaoMarkdown };
  });

// ---------- 7) Analisar desempenho e recomendar ajustes ----------
const desempenhoInput = z.object({
  diasParaProva: z.number().int().min(1).max(800),
  porMateria: z.array(z.object({
    materia: z.string().min(1).max(60),
    acertos: z.number().int().min(0),
    total: z.number().int().min(0),
    topicosFracos: z.array(z.string().min(1).max(120)).max(20).optional(),
  })).min(1).max(30),
  horasSemanais: z.number().min(1).max(80),
});

export const analisarDesempenho = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => desempenhoInput.parse(input))
  .handler(async ({ data }) => {
    const prompt = `Analise o desempenho e recomende AJUSTES no cronograma.

Contexto:
- Dias até a prova: ${data.diasParaProva}
- Horas semanais disponíveis: ${data.horasSemanais}h
- Desempenho por matéria: ${JSON.stringify(data.porMateria)}

Retorne JSON EXATO:
{
  "diagnostico": "string com leitura geral do momento do aluno",
  "prioridades": [ { "materia": "string", "motivo": "string", "horasSemanaisRecomendadas": 4 } ],
  "ajustes": [ { "acao": "aumentar|reduzir|incluir|remover", "alvo": "string", "detalhe": "string" } ],
  "proximaSemana": [ { "dia": "Seg", "foco": "string", "duracaoMin": 90 } ]
}`;
    const raw = await callGemini(prompt, { systemInstruction: SYSTEM_TUTOR, json: true, temperature: 0.3 });
    return parseJson<{
      diagnostico: string;
      prioridades: any[];
      ajustes: any[];
      proximaSemana: any[];
    }>(raw);
  });
