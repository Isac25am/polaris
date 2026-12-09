import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getProfile } from "@/lib/profile.functions";
import { getCycleQueue, generateCycle, markBlockDone } from "@/lib/plan.functions";
import { VESTIBULARES } from "@/lib/vestibulares";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import {
  Sparkles, Clock, ChevronRight, BookOpen, Brain, Target, CalendarCheck,
  Repeat, CalendarDays,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Cronograma — Polaris Roadmap" }] }),
  component: Dashboard,
});

type Block = {
  id: string;
  materia: string;
  topico: string;
  descricao: string | null;
  duracao_min: number;
  disponivel_em: string;
  concluido: boolean;
  tipo: string;
  passada: number;
};

type QueueData = {
  hoje: Block[];
  semana: Block[];
  futuros: Block[];
  total: number;
  feitos: number;
  minutosTotais: number;
  minutosFeitos: number;
  marcos: unknown[];
  proximaProva: { key: string; nome: string; dataProva: string; diasRestantes: number } | null;
};

const QUEUE_FALLBACK: QueueData = {
  hoje: [], semana: [], futuros: [], total: 0, feitos: 0,
  minutosTotais: 0, minutosFeitos: 0, marcos: [], proximaProva: null,
};

function withFallback<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    let done = false;
    const timer = setTimeout(() => { if (!done) { done = true; resolve(fallback); } }, ms);
    promise
      .then((v) => { if (!done) { done = true; clearTimeout(timer); resolve(v); } })
      .catch(() => { if (!done) { done = true; clearTimeout(timer); resolve(fallback); } });
  });
}

function todayIsoStr() {
  const d = new Date(); d.setHours(0, 0, 0, 0);
  return d.toISOString().slice(0, 10);
}

function Dashboard() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const fetchProfile = useServerFn(getProfile);
  const fetchQueue = useServerFn(getCycleQueue);
  const gen = useServerFn(generateCycle);
  const toggleDone = useServerFn(markBlockDone);

  const { data: profile, isLoading: lp } = useQuery({
    queryKey: ["profile"],
    queryFn: () => fetchProfile(),
    staleTime: 60_000,
  });

  const { data: q, isLoading: lq } = useQuery({
    queryKey: ["cycle"],
    queryFn: () => withFallback(fetchQueue(), 3000, QUEUE_FALLBACK),
    staleTime: 30_000,
  });

  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    if (profile && !profile.onboarding_concluido) navigate({ to: "/onboarding" });
  }, [profile, navigate]);

  async function gerar() {
    setGenerating(true);
    try {
      const r = await gen();
      await qc.invalidateQueries({ queryKey: ["cycle"] });
      toast.success(`Cronograma de ${r.dias} dias pronto!`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao gerar.");
    } finally { setGenerating(false); }
  }

  if (lp || lq) return <DashboardSkeleton />;

  const vestibulares = (profile?.vestibulares as string[]) ?? [];
  const hoje = (q?.hoje ?? []) as Block[];
  const semana = (q?.semana ?? []) as Block[];
  const total = q?.total ?? 0;
  const proxima = q?.proximaProva;
  const todayIso = todayIsoStr();

  const hojeMinutos = hoje.reduce((s, b) => s + b.duracao_min, 0);
  const hojeFeitos = hoje.filter((b) => b.concluido).length;
  const hojeProg = hoje.length ? Math.round((hojeFeitos / hoje.length) * 100) : 0;
  const hojePorMateria = hoje.reduce<Record<string, number>>((acc, b) => {
    acc[b.materia] = (acc[b.materia] ?? 0) + b.duracao_min; return acc;
  }, {});

  async function onToggle(b: Block, v: boolean) {
    const r = await toggleDone({ data: { blockId: b.id, concluido: v } });
    qc.invalidateQueries({ queryKey: ["cycle"] });
    if (v && r?.revisaoAgendada) {
      toast.success(`Revisão ${r.revisaoAgendada.passada}ª agendada para ${formatDate(r.revisaoAgendada.disponivelEm)}.`);
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-6 py-10 relative">
      {generating && <GeneratingOverlay />}

      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">Olá, {profile?.nome ?? "estudante"}</p>
          <h1 className="text-3xl font-bold tracking-tight">O que estudar hoje</h1>
          <p className="mt-1 text-sm text-muted-foreground max-w-xl">
            3 a 4 blocos focados, entre 30 e 60 min, priorizados pela IA conforme a sua banca.
          </p>
        </div>
        {proxima && (
          <div className="rounded-xl border border-border bg-gradient-to-br from-deep-blue/10 to-forest/10 px-5 py-3 text-right">
            <p className="text-xs text-muted-foreground">{proxima.nome}</p>
            <p className="text-3xl font-bold text-deep-blue leading-none">
              {proxima.diasRestantes}<span className="text-base font-medium text-muted-foreground"> dias</span>
            </p>
          </div>
        )}
      </header>

      {total === 0 ? (
        <div className="mt-12 rounded-2xl border border-dashed border-border bg-surface p-10 text-center">
          <Sparkles className="mx-auto h-10 w-10 text-forest" />
          <h2 className="mt-4 text-xl font-bold">Vamos montar seu cronograma completo</h2>
          <p className="mt-2 text-muted-foreground max-w-md mx-auto">
            A IA vai criar um plano dia a dia ({vestibulares.map((v) => VESTIBULARES[v as keyof typeof VESTIBULARES]?.nome ?? v).join(", ") || "—"}) com priorização inteligente até sua prova.
          </p>
          <Button onClick={gerar} disabled={generating} size="lg" className="mt-6">
            {generating ? "Gerando..." : "Gerar cronograma com IA"}
          </Button>
        </div>
      ) : (
        <>
          <VisaoSemanal semana={semana} todayIso={todayIso} />

          <section className="mt-8">
            <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
              <div>
                <h2 className="text-xl font-bold tracking-tight flex items-center gap-2">
                  <CalendarDays className="h-5 w-5 text-deep-blue" /> Hoje
                </h2>
                <p className="text-sm text-muted-foreground">
                  {hoje.length} blocos · {Math.round(hojeMinutos / 60 * 10) / 10}h · {hojeFeitos}/{hoje.length} concluídos
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={gerar} disabled={generating}>
                <Sparkles className="mr-2 h-4 w-4" />
                Regenerar
              </Button>
            </div>

            {hoje.length > 0 && (
              <div className="mb-4 flex flex-wrap items-center gap-2">
                <Progress value={hojeProg} className="flex-1 min-w-[160px]" />
                <span className="text-xs font-semibold text-deep-blue">{hojeProg}%</span>
              </div>
            )}

            {Object.keys(hojePorMateria).length > 0 && (
              <div className="mb-4 flex flex-wrap gap-2">
                {Object.entries(hojePorMateria).map(([m, min]) => (
                  <span key={m} className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs">
                    <span className="font-semibold">{m}</span>
                    <span className="text-muted-foreground">{min} min</span>
                  </span>
                ))}
              </div>
            )}

            <ul className="space-y-2">
              {hoje.map((b, idx) => (
                <BlockRow key={b.id} block={b} idx={idx} onToggle={onToggle} />
              ))}
              {hoje.length === 0 && (
                <li className="rounded-xl border border-dashed border-border bg-surface p-6 text-center text-sm text-muted-foreground">
                  Nada planejado para hoje. Aproveite um descanso ativo — ou regenere o cronograma.
                </li>
              )}
            </ul>
          </section>
        </>
      )}
    </main>
  );
}

const DAY_NAMES = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function VisaoSemanal({ semana, todayIso }: { semana: Block[]; todayIso: string }) {
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(`${todayIso}T00:00:00`);
    d.setDate(d.getDate() + i);
    return { date: d, iso: d.toISOString().slice(0, 10) };
  });

  const byDay = new Map<string, Block[]>();
  semana.forEach((b) => {
    const k = b.disponivel_em;
    byDay.set(k, [...(byDay.get(k) ?? []), b]);
  });

  return (
    <section className="mt-8">
      <h2 className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-3">Visão Semanal</h2>
      <div className="grid grid-cols-7 gap-1.5">
        {days.map(({ date, iso }) => {
          const blocks = byDay.get(iso) ?? [];
          const isToday = iso === todayIso;
          const done = blocks.filter((b) => b.concluido).length;
          const minutos = blocks.reduce((s, b) => s + b.duracao_min, 0);
          return (
            <div
              key={iso}
              className={`rounded-xl border p-2 text-center ${
                isToday
                  ? "border-deep-blue bg-soft-blue"
                  : "border-border bg-surface"
              }`}
            >
              <p className={`text-[10px] font-bold uppercase tracking-wider ${isToday ? "text-deep-blue" : "text-muted-foreground"}`}>
                {DAY_NAMES[date.getDay()]}
              </p>
              <p className={`text-xl font-bold leading-tight ${isToday ? "text-deep-blue" : "text-foreground"}`}>
                {date.getDate()}
              </p>
              {blocks.length > 0 ? (
                <>
                  <p className="mt-1 text-xs font-semibold">{blocks.length} bloco{blocks.length > 1 ? "s" : ""}</p>
                  <p className="text-[10px] text-muted-foreground">{minutos}min</p>
                  {done > 0 && (
                    <p className="text-[10px] font-semibold text-forest">{done}✓</p>
                  )}
                </>
              ) : (
                <p className="mt-1 text-[10px] text-muted-foreground">—</p>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function BlockRow({ block: b, idx, onToggle }: { block: Block; idx: number; onToggle: (b: Block, v: boolean) => void }) {
  return (
    <li className="group rounded-xl border border-border bg-surface p-4 hover:border-deep-blue/40">
      <div className="flex items-start gap-4">
        <div className="flex flex-col items-center pt-1">
          <span className="text-xs font-bold text-muted-foreground">{String(idx + 1).padStart(2, "0")}</span>
          <Checkbox
            checked={b.concluido}
            onCheckedChange={(v) => onToggle(b, !!v)}
            className="mt-2"
          />
        </div>
        <Link to="/estudar/$planItemId" params={{ planItemId: b.id }} className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {b.tipo === "revisao" ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-warm-amber/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-warm-amber">
                <Repeat className="h-3 w-3" /> Revisão {b.passada}ª
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-forest/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-forest">
                <BookOpen className="h-3 w-3" /> Estudo
              </span>
            )}
            <span className="text-xs text-muted-foreground">{b.materia}</span>
          </div>
          <p className={`mt-1 font-semibold ${b.concluido ? "line-through text-muted-foreground" : "text-foreground"}`}>{b.topico}</p>
          {b.descricao && <p className="text-sm text-muted-foreground mt-0.5 line-clamp-2">{b.descricao}</p>}
          <p className="mt-1 text-xs text-muted-foreground"><Clock className="inline h-3 w-3" /> {b.duracao_min} min</p>
        </Link>
        <ChevronRight className="h-5 w-5 text-muted-foreground self-center opacity-0 group-hover:opacity-100" />
      </div>
    </li>
  );
}

function formatDate(iso: string) {
  const d = new Date(`${iso}T00:00:00`);
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
}

function DashboardSkeleton() {
  return (
    <main className="mx-auto max-w-6xl px-6 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Skeleton className="h-4 w-36 mb-2" />
          <Skeleton className="h-8 w-64" />
          <Skeleton className="mt-2 h-4 w-80" />
        </div>
        <Skeleton className="h-16 w-32 rounded-xl" />
      </div>
      <div className="mt-8">
        <Skeleton className="h-4 w-24 mb-3" />
        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: 7 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}
        </div>
      </div>
      <div className="mt-8 space-y-2">
        <div className="flex justify-between mb-4">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-8 w-28 rounded-lg" />
        </div>
        {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[88px] rounded-xl" />)}
      </div>
    </main>
  );
}

function GeneratingOverlay() {
  const steps = [
    { icon: Brain, label: "Analisando seu perfil e desempenho" },
    { icon: Target, label: "Priorizando temas de alta incidência" },
    { icon: CalendarDays, label: "Distribuindo os dias até a prova" },
    { icon: CalendarCheck, label: "Intercalando matérias e revisões" },
  ];
  const [active, setActive] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setActive((a) => (a + 1) % steps.length), 1600);
    return () => clearInterval(t);
  }, [steps.length]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/85 backdrop-blur-sm">
      <div className="w-full max-w-md mx-6 rounded-2xl border border-border bg-surface p-8 shadow-2xl">
        <div className="flex items-center justify-center gap-3">
          <Sparkles className="h-8 w-8 text-forest" />
          <span className="text-lg font-bold tracking-tight">Montando seu plano</span>
        </div>
        <p className="mt-2 text-center text-sm text-muted-foreground">
          A IA está distribuindo os tópicos dia a dia até sua prova.
        </p>
        <ul className="mt-6 space-y-3">
          {steps.map((s, i) => {
            const Icon = s.icon;
            const done = i < active;
            const cur = i === active;
            return (
              <li key={i} className={`flex items-center gap-3 ${cur ? "opacity-100" : done ? "opacity-60" : "opacity-40"}`}>
                <div className={`flex h-8 w-8 items-center justify-center rounded-full border ${cur ? "border-forest bg-forest/10 text-forest" : done ? "border-forest/40 bg-forest/5 text-forest" : "border-border text-muted-foreground"}`}>
                  <Icon className="h-4 w-4" />
                </div>
                <span className={`text-sm ${cur ? "font-semibold text-foreground" : "text-muted-foreground"}`}>{s.label}</span>
              </li>
            );
          })}
        </ul>
        <div className="mt-6 h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div
            className="h-full bg-gradient-to-r from-deep-blue to-forest"
            style={{ width: `${((active + 1) / steps.length) * 100}%` }}
          />
        </div>
      </div>
    </div>
  );
}
