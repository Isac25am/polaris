import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { generateText, Output } from "ai";
import { z } from "zod";
import { getLovableAi, DEFAULT_MODEL } from "./ai-gateway.server";
import { guiaDaBanca, questoesSchema, relatorioSchema } from "./ai-prompts";

export const generateQuestionsForPlanItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ planItemId: z.string().uuid(), quantidade: z.number().int().min(1).max(10).default(5) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: item, error: itErr } = await supabase
      .from("study_blocks").select("*").eq("id", data.planItemId).eq("user_id", userId).single();
    if (itErr || !item) throw new Error("Tópico não encontrado.");

    // Reuse if already generated for this plan item
    const { data: existing } = await supabase
      .from("generated_questions").select("*").eq("plan_item_id", item.id).eq("user_id", userId);
    if (existing && existing.length >= data.quantidade) {
      return { questoes: existing.slice(0, data.quantidade) };
    }

    const prompt = `Você é um elaborador de questões idêntico em estilo à banca informada.

CONTEXTO:
- Vestibular: ${item.vestibular}
- Matéria: ${item.materia}
- Tópico: ${item.topico}

GUIA DA BANCA:
${guiaDaBanca(item.vestibular)}

TAREFA:
Gere ${data.quantidade} questões inéditas SOBRE O TÓPICO acima, no formato e dificuldade da banca.
- ENEM: 5 alternativas (A-E), contextualizadas com texto-base curto antes do enunciado.
- UERJ: 4 alternativas (A-D), enunciado direto e formal.
Cada questão precisa de: enunciado completo, alternativas (letra + texto), letra correta, explicação didática (por que a correta está certa e por que as outras estão erradas), dificuldade (facil|media|dificil).`;

    const lovable = getLovableAi();
    const { experimental_output } = await generateText({
      model: lovable(DEFAULT_MODEL),
      experimental_output: Output.object({ schema: questoesSchema }),
      prompt,
    });

    const out = experimental_output as z.infer<typeof questoesSchema>;

    const rows = out.questoes.map((q) => ({
      user_id: userId,
      plan_item_id: item.id,
      vestibular: item.vestibular,
      materia: item.materia,
      topico: item.topico,
      enunciado: q.enunciado,
      alternativas: q.alternativas,
      correta: q.correta,
      explicacao: q.explicacao,
      dificuldade: q.dificuldade,
    }));

    const { data: inserted, error: insErr } = await supabase
      .from("generated_questions").insert(rows).select();
    if (insErr) throw new Error(insErr.message);
    return { questoes: inserted ?? [] };
  });

export const submitAttempt = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ questionId: z.string().uuid(), escolhida: z.string().regex(/^[A-E]$/) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: q, error } = await supabase
      .from("generated_questions").select("*").eq("id", data.questionId).eq("user_id", userId).single();
    if (error || !q) throw new Error("Questão não encontrada.");

    const acertou = q.correta === data.escolhida;

    const { error: aErr } = await supabase.from("question_attempts").insert({
      user_id: userId,
      question_id: q.id,
      vestibular: q.vestibular,
      materia: q.materia,
      topico: q.topico,
      escolhida: data.escolhida,
      acertou,
    });
    if (aErr) throw new Error(aErr.message);

    return { acertou, correta: q.correta, explicacao: q.explicacao };
  });

export const getOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: attempts } = await supabase
      .from("question_attempts")
      .select("materia, topico, acertou, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(500);

    const lista = attempts ?? [];
    const total = lista.length;
    const acertos = lista.filter((a) => a.acertou).length;
    const taxa = total ? Math.round((acertos / total) * 100) : 0;

    const porMateria: Record<string, { total: number; acertos: number }> = {};
    const porTopico: Record<string, { materia: string; total: number; acertos: number }> = {};
    for (const a of lista) {
      porMateria[a.materia] ??= { total: 0, acertos: 0 };
      porMateria[a.materia].total++;
      if (a.acertou) porMateria[a.materia].acertos++;
      const k = `${a.materia} — ${a.topico}`;
      porTopico[k] ??= { materia: a.materia, total: 0, acertos: 0 };
      porTopico[k].total++;
      if (a.acertou) porTopico[k].acertos++;
    }

    const fracos = Object.entries(porTopico)
      .map(([k, v]) => ({ chave: k, ...v, taxa: v.total ? v.acertos / v.total : 0 }))
      .filter((t) => t.total >= 2)
      .sort((a, b) => a.taxa - b.taxa)
      .slice(0, 5);

    const { data: planos } = await supabase
      .from("study_blocks").select("concluido").eq("user_id", userId);
    const planTotal = planos?.length ?? 0;
    const planFeitos = planos?.filter((p) => p.concluido).length ?? 0;

    return { total, acertos, taxa, porMateria, fracos, planTotal, planFeitos };
  });

export const generateWeaknessReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ materia: z.string().min(1), topico: z.string().min(1) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: attempts } = await supabase
      .from("question_attempts")
      .select("acertou, escolhida, created_at, question_id")
      .eq("user_id", userId)
      .eq("materia", data.materia)
      .eq("topico", data.topico)
      .order("created_at", { ascending: false })
      .limit(30);

    const lista = attempts ?? [];
    const total = lista.length;
    const erros = lista.filter((a) => !a.acertou).length;

    const prompt = `Você é um tutor analisando o desempenho de um aluno.

DADOS:
- Matéria: ${data.materia}
- Tópico: ${data.topico}
- Tentativas recentes: ${total}, sendo ${erros} erros.

TAREFA:
Escreva um RELATÓRIO DE PONTOS FRACOS em markdown (~300-500 palavras) com:
## Diagnóstico
(o que provavelmente o aluno está confundindo no tópico)
## Conceitos-chave para revisar
(lista com 3-6 itens objetivos)
## Plano de recuperação (próximos 7 dias)
(plano concreto, dia-a-dia)
## Sinais de melhora
(como o aluno saberá que está evoluindo)
Use tom acolhedor mas honesto.`;

    const lovable = getLovableAi();
    const { experimental_output } = await generateText({
      model: lovable(DEFAULT_MODEL),
      experimental_output: Output.object({ schema: relatorioSchema }),
      prompt,
    });

    const out = experimental_output as z.infer<typeof relatorioSchema>;

    const { data: saved, error } = await supabase
      .from("weakness_reports")
      .insert({
        user_id: userId,
        materia: data.materia,
        topico: data.topico,
        relatorio_markdown: out.relatorioMarkdown,
      })
      .select().single();
    if (error) throw new Error(error.message);

    return saved;
  });
