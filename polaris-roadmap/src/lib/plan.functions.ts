import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { generateText } from "ai";
import { z } from "zod";
import { getLovableAi, DEFAULT_MODEL } from "./ai-gateway.server";
import { guiaDaBanca } from "./ai-prompts";
import { VESTIBULARES, proximaVestibularInfo, diasRestantes } from "./vestibulares";

const REVISION_INTERVALS_DAYS = [1, 7, 30];

const itemSchema = z.object({
  diaIndice: z.number().int().min(0),
  materia: z.string().min(1),
  topico: z.string().min(1),
  descricao: z.string().min(1),
  duracaoMin: z.number().int(),
  vestibular: z.string().min(1),
});
const planoSchema = z.object({ itens: z.array(itemSchema) });
type StudyPlan = z.infer<typeof planoSchema>;

function normalizeDuration(value: unknown) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 45;
  const options = [30, 45, 60];
  return options.reduce(
    (best, cur) => (Math.abs(cur - parsed) < Math.abs(best - parsed) ? cur : best),
    45,
  );
}

function normalizeVestibular(value: unknown, allowed: string[]) {
  const raw = String(value ?? "").trim();
  if (allowed.includes(raw)) return raw;
  const upper = raw.toUpperCase();
  return allowed.find((i) => i.toUpperCase() === upper) ?? allowed[0] ?? "ENEM_2026";
}

function getJsonCandidates(text: string) {
  const trimmed = text.trim();
  const out = new Set<string>();
  if (trimmed) out.add(trimmed);
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1]?.trim();
  if (fenced) out.add(fenced);
  const f = trimmed.indexOf("{"); const l = trimmed.lastIndexOf("}");
  if (f >= 0 && l > f) out.add(trimmed.slice(f, l + 1));
  return Array.from(out);
}

function normalizePlanPayload(payload: unknown, vestibulares: string[], horizonDays: number) {
  const src = Array.isArray(payload)
    ? payload
    : payload && typeof payload === "object"
      ? ((payload as Record<string, unknown>).itens
          ?? (payload as Record<string, unknown>).blocos
          ?? (payload as Record<string, unknown>).cronograma)
      : [];
  const raw = Array.isArray(src) ? src : [];
  const itens = raw.flatMap((r) => {
    if (!r || typeof r !== "object") return [];
    const it = r as Record<string, unknown>;
    const materia = String(it.materia ?? it.area ?? it.disciplina ?? "").trim();
    const topico = String(it.topico ?? it.tema ?? it.assunto ?? "").trim();
    const descricao = String(it.descricao ?? it.atividade ?? it.detalhes ?? "").trim();
    if (!materia || !topico || !descricao) return [];
    const diaRaw = Number(it.diaIndice ?? it.dia ?? it.day ?? 0);
    const diaIndice = Math.max(0, Math.min(horizonDays - 1, Number.isFinite(diaRaw) ? Math.floor(diaRaw) : 0));
    return [{
      diaIndice,
      materia,
      topico,
      descricao,
      duracaoMin: normalizeDuration(it.duracaoMin ?? it.duracao ?? it.duration),
      vestibular: normalizeVestibular(it.vestibular ?? it.banca, vestibulares),
    }];
  });
  return planoSchema.parse({ itens });
}

function parsePlan(text: string, vestibulares: string[], horizonDays: number): StudyPlan {
  for (const c of getJsonCandidates(text)) {
    try {
      const parsed = JSON.parse(c);
      const n = normalizePlanPayload(parsed, vestibulares, horizonDays);
      if (n.itens.length > 0) return n;
    } catch { continue; }
  }
  throw new Error("A IA retornou um plano em formato inválido.");
}

function todayIso() {
  const d = new Date(); d.setHours(0, 0, 0, 0);
  return d.toISOString().slice(0, 10);
}
function addDaysIso(days: number, base?: Date) {
  const d = base ? new Date(base) : new Date();
  d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export const getCycleQueue = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const today = todayIso();
    const in7 = addDaysIso(7);

    const { data: profile } = await supabase
      .from("profiles").select("vestibulares, horas_dia, dias_semana").eq("id", userId).single();

    // Blocos pendentes até daqui 7 dias (cronograma visível)
    const { data: semana, error: eS } = await supabase
      .from("study_blocks")
      .select("*")
      .eq("user_id", userId)
      .eq("concluido", false)
      .lte("disponivel_em", in7)
      .order("disponivel_em", { ascending: true })
      .order("ordem", { ascending: true });
    if (eS) throw new Error(eS.message);

    // Revisões/blocos no futuro além de 7 dias
    const { data: futuros, error: eF } = await supabase
      .from("study_blocks")
      .select("*")
      .eq("user_id", userId)
      .eq("concluido", false)
      .gt("disponivel_em", in7)
      .order("disponivel_em", { ascending: true })
      .limit(30);
    if (eF) throw new Error(eF.message);

    // Totais para Jornada
    const { data: todos } = await supabase
      .from("study_blocks")
      .select("duracao_min, concluido, disponivel_em")
      .eq("user_id", userId);

    const total = todos?.length ?? 0;
    const feitos = todos?.filter((b) => b.concluido).length ?? 0;
    const minutosTotais = todos?.reduce((s, b) => s + (b.duracao_min ?? 0), 0) ?? 0;
    const minutosFeitos = todos?.filter((b) => b.concluido).reduce((s, b) => s + (b.duracao_min ?? 0), 0) ?? 0;

    // Próximos marcos: revisões + redação + simulado nos próximos 30 dias
    const horizonteIso = addDaysIso(30);
    const { data: marcosRaw } = await supabase
      .from("study_blocks")
      .select("id, materia, topico, tipo, passada, disponivel_em")
      .eq("user_id", userId)
      .eq("concluido", false)
      .gte("disponivel_em", today)
      .lte("disponivel_em", horizonteIso)
      .order("disponivel_em", { ascending: true });

    const marcos = (marcosRaw ?? [])
      .filter((b) => b.tipo === "revisao" || /reda|simulad/i.test(b.materia + b.topico))
      .slice(0, 4);

    const vestibulares = (profile?.vestibulares as string[] | null) ?? [];
    const proximo = proximaVestibularInfo(vestibulares);

    return {
      hoje: (semana ?? []).filter((b) => b.disponivel_em <= today),
      semana: semana ?? [],
      futuros: futuros ?? [],
      total, feitos,
      minutosTotais, minutosFeitos,
      marcos,
      proximaProva: proximo
        ? { key: proximo.key, nome: proximo.nome, dataProva: proximo.dataProva, diasRestantes: diasRestantes(proximo.dataProva) }
        : null,
    };
  });

export const generateCycle = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;

    const { data: profile, error: pErr } = await supabase
      .from("profiles").select("*").eq("id", userId).single();
    if (pErr) throw new Error(pErr.message);
    if (!profile) throw new Error("Perfil não encontrado");

    const vestibulares = (profile.vestibulares as string[] | null) ?? [];
    if (vestibulares.length === 0) throw new Error("Selecione ao menos um vestibular no seu perfil.");

    const proxima = proximaVestibularInfo(vestibulares);
    const diasAteProva = proxima ? Math.max(7, diasRestantes(proxima.dataProva)) : 60;
    const horizonDays = Math.min(28, diasAteProva); // gera plano detalhado das próximas 4 semanas (regenerável)

    const { data: attempts } = await supabase
      .from("question_attempts")
      .select("materia, topico, acertou")
      .eq("user_id", userId)
      .order("created_at", { ascending: false }).limit(200);

    const erros: Record<string, number> = {};
    const acertos: Record<string, number> = {};
    for (const a of attempts ?? []) {
      const k = `${a.materia} — ${a.topico}`;
      if (a.acertou) acertos[k] = (acertos[k] ?? 0) + 1;
      else erros[k] = (erros[k] ?? 0) + 1;
    }
    const fracos = Object.entries(erros).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([t]) => t);
    const fortes = Object.entries(acertos).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([t]) => t);

    const autoavaliacao = (profile.autoavaliacao as Record<string, number>) ?? {};
    const guias = vestibulares.map((v) => `=== ${v} ===\n${guiaDaBanca(v)}`).join("\n\n");

    // MVP: cronograma RACIONAL — 2 a 4h/dia, 3-4 blocos, 30-60 min cada.
    const horasDiaRaw = Number(profile.horas_dia) || 3;
    const horasDia = Math.max(2, Math.min(4, horasDiaRaw));
    const diasSemana = Number(profile.dias_semana) || 6;
    const minutosPorDia = Math.round(horasDia * 60); // 120 a 240 min
    const blocosPorDia = Math.max(3, Math.min(4, Math.round(minutosPorDia / 50)));
    const totalBlocos = Math.min(112, horizonDays * blocosPorDia);

    const prompt = `Você é o melhor tutor particular do Brasil para vestibular — especialista em Ciclo de Estudos (Alexandre Meirelles), Repetição Espaçada (Ebbinghaus), Interleaved Practice e Active Recall.

Sua tarefa: montar um CRONOGRAMA DIÁRIO DETALHADO para as próximas ${horizonDays} dias, distribuindo blocos de estudo dia a dia. Cada bloco tem um campo "diaIndice" (0 = HOJE, 1 = amanhã, ..., ${horizonDays - 1} = último dia da janela).

# PERFIL
- Vestibulares-alvo: ${vestibulares.map((v) => VESTIBULARES[v as keyof typeof VESTIBULARES]?.nome ?? v).join(", ")}
- Próxima prova: ${proxima?.nome ?? "—"} em ${diasAteProva} dias
- Disponibilidade: ${horasDia}h/dia × ${diasSemana} dias/semana (~${minutosPorDia} min/dia)
- Autoavaliação 1-5 (1 fraco, 5 forte): ${JSON.stringify(autoavaliacao)}
- Tópicos com ERROS recentes (atacar primeiro): ${fracos.length ? fracos.join("; ") : "sem histórico"}
- Tópicos DOMINADOS (revisar com espaçamento maior): ${fortes.length ? fortes.join("; ") : "—"}

# GUIA DAS BANCAS
${guias}

# PRIORIZAÇÃO INTELIGENTE (obrigatória)
Distribua os tópicos ponderando 4 fatores:
1. **Frequência histórica na banca** — temas que mais caem ganham mais blocos. Ex.: ENEM → Função, Estatística, Ecologia, Estado Novo; UERJ → obra literária do ano, interpretação textual, química orgânica.
2. **Dificuldade intrínseca** — tópicos densos (Termoquímica, Geometria Analítica, Sintaxe) merecem blocos próprios e revisão mais cedo.
3. **Desempenho do aluno** — tópicos com erros aparecem nos PRIMEIROS dias e voltam em revisão espaçada; tópicos dominados aparecem só para manutenção.
4. **Tempo restante até a prova** (${diasAteProva} dias) — se < 60 dias, foque em alta-incidência e simulados; se > 60, construa fundamentos.

# REGRAS DO CRONOGRAMA (RÍGIDAS — MVP RACIONAL)
- Gere EXATAMENTE ${totalBlocos} blocos, distribuídos em EXATAMENTE ${blocosPorDia} blocos por dia (dias 0 a ${horizonDays - 1}).
- LIMITE DIÁRIO ABSOLUTO: máximo ${blocosPorDia} blocos por dia, soma diária ENTRE ${minutosPorDia - 30} e ${minutosPorDia} min. NUNCA ultrapasse ${minutosPorDia} min em um dia.
- Cada bloco DEVE ter duracaoMin de 30, 45 ou 60 min. Nunca mais que 60.
- Em CADA dia, use matérias DIFERENTES (interleaved practice — proibido 2 blocos da mesma matéria no mesmo dia).
- Ao longo da semana, cubra todas as áreas: Matemática, Linguagens, Redação, Ciências da Natureza, Ciências Humanas. Para UERJ, inclua Literatura/obra do ano.
- Inclua 1 bloco de **Redação** por semana.
- Tópicos cirúrgicos e específicos. NUNCA "Revisar Matemática". Use: "Função quadrática: vértice e Bhaskara", "Era Vargas: Estado Novo".
- Descrição = AÇÃO concreta + active recall: ex. "Estudar vértice; resolver 6 questões ENEM 2020-2023; explicar com suas palavras."

# CAMPOS
- diaIndice (0..${horizonDays - 1}) — qual dia do horizonte
- materia, topico (específico), descricao (1-2 frases acionáveis com active recall + pausa)
- duracaoMin (30/45/60)
- vestibular (uma de: ${vestibulares.join(", ")})

RETORNE SOMENTE JSON VÁLIDO. Sem markdown, sem crases, sem explicações.
Formato:
{
  "itens": [
    { "diaIndice": 0, "materia": "Matemática", "topico": "Função quadrática: vértice e raízes", "descricao": "...", "duracaoMin": 45, "vestibular": "${vestibulares[0]}" }
  ]
}`;

    const lovable = getLovableAi();
    const model = lovable(DEFAULT_MODEL);
    let plano: StudyPlan;
    try {
      const { text } = await generateText({ model, prompt });
      try {
        plano = parsePlan(text, vestibulares, horizonDays);
      } catch (parseError) {
        const { text: repaired } = await generateText({
          model,
          prompt: `Corrija e devolva JSON válido {"itens":[...]} com cada item tendo: diaIndice (0..${horizonDays - 1}), materia, topico, descricao, duracaoMin, vestibular (em [${vestibulares.join(", ")}]). Retorne SOMENTE JSON.\n\nCONTEÚDO:\n${text}`,
        });
        plano = parsePlan(repaired, vestibulares, horizonDays);
        console.warn("Plano reparado:", parseError);
      }
    } catch (err) {
      console.error("Falha ao gerar plano", err);
      throw new Error("Não consegui montar o cronograma agora. Tente novamente.");
    }

    if (plano.itens.length === 0) throw new Error("A IA não conseguiu montar um plano aproveitável.");

    // Apaga blocos não-concluídos antigos
    await supabase.from("study_blocks").delete().eq("user_id", userId).eq("concluido", false);

    const baseDate = new Date(); baseDate.setHours(0, 0, 0, 0);
    // Enforcement: cap rígido de blocos/dia, duração ≤ 60, soma diária ≤ minutosPorDia
    const counterPorDia = new Map<number, number>();
    const minDiaMap = new Map<number, number>();
    const rows = [] as {
      user_id: string; ordem: number; tipo: string; passada: number;
      vestibular: string; materia: string; topico: string; descricao: string;
      duracao_min: number; disponivel_em: string;
    }[];
    for (const it of plano.itens) {
      const ord = counterPorDia.get(it.diaIndice) ?? 0;
      const minDia = minDiaMap.get(it.diaIndice) ?? 0;
      const dur = Math.min(60, Math.max(30, it.duracaoMin));
      if (ord >= blocosPorDia) continue;
      if (minDia + dur > minutosPorDia + 15) continue;
      counterPorDia.set(it.diaIndice, ord + 1);
      minDiaMap.set(it.diaIndice, minDia + dur);
      rows.push({
        user_id: userId,
        ordem: it.diaIndice * 100 + ord,
        tipo: "estudo",
        passada: 0,
        vestibular: it.vestibular,
        materia: it.materia,
        topico: it.topico,
        descricao: it.descricao,
        duracao_min: dur,
        disponivel_em: addDaysIso(it.diaIndice, baseDate),
      });
    }

    const { error: insErr } = await supabase.from("study_blocks").insert(rows);
    if (insErr) throw new Error(insErr.message);

    return { ok: true, total: rows.length, dias: horizonDays };
  });

export const markBlockDone = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ blockId: z.string().uuid(), concluido: z.boolean() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: bloco, error: bErr } = await supabase
      .from("study_blocks").select("*").eq("id", data.blockId).eq("user_id", userId).single();
    if (bErr || !bloco) throw new Error("Bloco não encontrado.");

    const { error: uErr } = await supabase
      .from("study_blocks")
      .update({
        concluido: data.concluido,
        concluido_em: data.concluido ? new Date().toISOString() : null,
      })
      .eq("id", bloco.id).eq("user_id", userId);
    if (uErr) throw new Error(uErr.message);

    if (!data.concluido) return { ok: true, revisaoAgendada: null };

    const proximaPassada = bloco.passada + 1;
    if (proximaPassada > REVISION_INTERVALS_DAYS.length) {
      return { ok: true, revisaoAgendada: null };
    }

    const { data: tentativas } = await supabase
      .from("question_attempts")
      .select("acertou, created_at")
      .eq("user_id", userId).eq("materia", bloco.materia).eq("topico", bloco.topico)
      .order("created_at", { ascending: false }).limit(15);

    let factor = 1.0;
    if (tentativas && tentativas.length >= 3) {
      const taxa = tentativas.filter((t) => t.acertou).length / tentativas.length;
      if (taxa >= 0.8) factor = 1.3;
      else if (taxa < 0.5) factor = 0.6;
    }

    const intervaloBase = REVISION_INTERVALS_DAYS[proximaPassada - 1];
    const intervaloAjustado = Math.max(1, Math.round(intervaloBase * factor));
    const disponivelEm = addDaysIso(intervaloAjustado);

    const origemId = bloco.origem_block_id ?? bloco.id;
    const { error: rErr } = await supabase.from("study_blocks").insert({
      user_id: userId,
      ordem: bloco.ordem,
      tipo: "revisao",
      origem_block_id: origemId,
      passada: proximaPassada,
      vestibular: bloco.vestibular,
      materia: bloco.materia,
      topico: bloco.topico,
      descricao: `Revisão ativa (${proximaPassada}ª passada) — sem reler a matéria, explique o conceito em voz alta, refaça 5 questões de cabeça e só então confira a apostila. Faça 10 min de pausa real ao final.`,
      duracao_min: bloco.duracao_min,
      disponivel_em: disponivelEm,
    });
    if (rErr) throw new Error(rErr.message);

    return { ok: true, revisaoAgendada: { passada: proximaPassada, disponivelEm } };
  });
