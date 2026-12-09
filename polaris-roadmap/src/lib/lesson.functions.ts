import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { generateText } from "ai";
import { z } from "zod";
import { getLovableAi, DEFAULT_MODEL } from "./ai-gateway.server";
import { aulaSchema, guiaDaBanca } from "./ai-prompts";

function parseAula(text: string): z.infer<typeof aulaSchema> {
  const trimmed = text.trim();
  const candidates: string[] = [];
  if (trimmed) candidates.push(trimmed);
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1]?.trim();
  if (fenced) candidates.push(fenced);
  const f = trimmed.indexOf("{");
  const l = trimmed.lastIndexOf("}");
  if (f >= 0 && l > f) candidates.push(trimmed.slice(f, l + 1));

  for (const c of candidates) {
    try {
      const parsed = JSON.parse(c);
      const out = aulaSchema.safeParse(parsed);
      if (out.success) return out.data;
    } catch {
      // continue
    }
  }

  // Fallback: split por marcador "## 📚" ou similar
  const split = trimmed.split(/\n#{1,3}\s*📚/);
  if (split.length >= 2) {
    return aulaSchema.parse({
      aulaMarkdown: split[0].trim(),
      apostilaMarkdown: "## 📚" + split.slice(1).join("\n## 📚").trim(),
    });
  }

  throw new Error("A IA retornou a aula em formato inválido. Tente novamente.");
}

export const getOrGenerateLesson = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ planItemId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: item, error: itErr } = await supabase
      .from("study_blocks")
      .select("*")
      .eq("id", data.planItemId)
      .eq("user_id", userId)
      .single();
    if (itErr || !item) throw new Error("Tópico não encontrado.");

    const { data: existing } = await supabase
      .from("study_sessions")
      .select("*")
      .eq("plan_item_id", item.id)
      .maybeSingle();
    if (existing?.aula_markdown && existing?.apostila_markdown) {
      return { session: existing, item };
    }

    const prompt = `Você é um dos melhores professores particulares do Brasil, especialista em preparar alunos para vestibulares de alto nível. Seu objetivo é entregar conteúdo de EXCELÊNCIA: claro, profundo, fiel à banca e que realmente ensina.

CONTEXTO DO BLOCO DE ESTUDO:
- Vestibular alvo: ${item.vestibular}
- Matéria: ${item.materia}
- Tópico: ${item.topico}
- Tipo de bloco: ${item.tipo === "revisao" ? `REVISÃO (${item.passada}ª passada — espaçada)` : "ESTUDO inicial"}
- Duração planejada: ${item.duracao_min} minutos
- Observações do cronograma: ${item.descricao ?? "—"}

GUIA DA BANCA (siga RIGOROSAMENTE o estilo de cobrança):
${guiaDaBanca(item.vestibular)}

Gere DOIS textos em português, em markdown impecável:

1) "aulaMarkdown" — AULA GUIADA (~600-900 palavras). Estrutura OBRIGATÓRIA:
   ## 🎯 O que você vai dominar
   Liste 3-5 objetivos de aprendizagem específicos e mensuráveis deste bloco.
   ## ⏱️ Como usar estes ${item.duracao_min} minutos
   Divida em blocos pomodoro concretos (ex.: "0-15 min: leia a seção X em voz alta"; "15-20 min: pausa de 5 min — levante, respire"; "20-40 min: refaça os exemplos sem olhar"; "40-${item.duracao_min} min: questões"). Inclua ao menos uma pausa.
   ## 📖 A ideia central
   Explicação intuitiva com analogia do dia a dia. Linguagem acessível, sem perder rigor.
   ## 🧠 Conceitos-chave
   Liste e defina cada um em 1-2 frases. Use **negrito** nos termos.
   ## ✍️ Exemplo resolvido (passo a passo)
   Um exemplo COMPLETO no estilo da banca, com cada passo justificado.
   ## 🔁 Active Recall — pergunte-se agora
   5 perguntas que o aluno DEVE responder de cabeça antes de seguir. Dê as respostas em <details><summary>Resposta</summary>...</details>.
   ## 💡 Resumo em 3 pontos
   Três frases finais matadoras.

${item.tipo === "revisao" ? `IMPORTANTE: este é um bloco de REVISÃO (${item.passada}ª passada). Foque em recuperação ativa: comece pelas perguntas, depois conceitos, depois um exemplo novo. Seja mais conciso na exposição.` : ""}

2) "apostilaMarkdown" — APOSTILA APROFUNDADA (~1000-1500 palavras). Estrutura OBRIGATÓRIA:
   ## 📚 Visão geral e por que cai
   Contexto histórico/conceitual + por que este tópico aparece nessa banca e como ela costuma cobrar.
   ## 🧩 Teoria completa
   Subseções com ###. Defina termos formalmente, traga fórmulas/regras destacadas em > blockquote, conecte com tópicos relacionados.
   ## 🛠️ 3 exemplos resolvidos (do fácil ao difícil)
   Cada um com enunciado no estilo da banca, resolução comentada e a "armadilha" típica.
   ## ⚠️ Erros comuns de quem se prepara
   Lista de 5-7 erros recorrentes com a correção ao lado.
   ## 🔗 Conexões com outros tópicos
   2-4 links conceituais com outras matérias/temas que costumam aparecer juntos.
   ## 📅 Quando revisar
   Recomende explicitamente: revisão em 24h, 7 dias e 30 dias (método da repetição espaçada já agendado pela plataforma).
   ## ✅ Checklist de domínio
   5-8 itens em checkbox markdown ("- [ ] Sei explicar X em 1 minuto") para o aluno autoavaliar.

Regras finais: nada de "como modelo de linguagem"; nada de avisos genéricos; vá direto ao conteúdo de altíssima qualidade. Markdown válido e bem formatado.

RETORNE SOMENTE UM OBJETO JSON VÁLIDO, sem markdown ao redor, sem crases, no formato EXATO:
{"aulaMarkdown": "<conteúdo markdown da aula>", "apostilaMarkdown": "<conteúdo markdown da apostila>"}
Escape corretamente quebras de linha como \\n e aspas como \\" dentro das strings JSON.`;

    const lovable = getLovableAi();
    let out: z.infer<typeof aulaSchema>;
    try {
      const { text } = await generateText({ model: lovable(DEFAULT_MODEL), prompt });
      try {
        out = parseAula(text);
      } catch {
        const { text: repaired } = await generateText({
          model: lovable(DEFAULT_MODEL),
          prompt: `Reescreva o conteúdo abaixo como JSON válido no formato {"aulaMarkdown":"...","apostilaMarkdown":"..."}, escapando quebras de linha como \\n e aspas como \\". Retorne SOMENTE o JSON.\n\nCONTEÚDO:\n${text}`,
        });
        out = parseAula(repaired);
      }
    } catch (err) {
      console.error("Falha ao gerar aula", err);
      throw new Error("Não consegui montar a aula agora. Tente novamente em alguns segundos.");
    }

    const { data: saved, error: sErr } = await supabase
      .from("study_sessions")
      .upsert(
        {
          user_id: userId,
          plan_item_id: item.id,
          aula_markdown: out.aulaMarkdown,
          apostila_markdown: out.apostilaMarkdown,
        },
        { onConflict: "plan_item_id" },
      )
      .select()
      .single();
    if (sErr) throw new Error(sErr.message);

    return { session: saved, item };
  });
