import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation } from "@tanstack/react-query";
import ReactMarkdown from "react-markdown";
import { getOrGenerateLesson } from "@/lib/lesson.functions";
import { generateQuestionsForPlanItem, submitAttempt } from "@/lib/question.functions";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { ArrowLeft, CheckCircle2, XCircle, Clock, BookOpen, Repeat, Brain, Coffee } from "lucide-react";

export const Route = createFileRoute("/_authenticated/estudar/$planItemId")({
  head: () => ({ meta: [{ title: "Estudar — Polaris Roadmap" }] }),
  component: Estudar,
});

function Estudar() {
  const { planItemId } = Route.useParams();
  const getLesson = useServerFn(getOrGenerateLesson);
  const getQuestions = useServerFn(generateQuestionsForPlanItem);
  const [activeTab, setActiveTab] = useState("aula");

  const { data, isLoading, error } = useQuery({
    queryKey: ["lesson", planItemId],
    queryFn: () => getLesson({ data: { planItemId } }),
    staleTime: Infinity,
  });

  const questionsQ = useQuery({
    queryKey: ["questions", planItemId],
    queryFn: () => getQuestions({ data: { planItemId, quantidade: 5 } }),
    enabled: activeTab === "questoes",
    staleTime: Infinity,
  });

  if (isLoading) return <EstudarSkeleton />;

  if (error || !data) {
    return (
      <div className="mx-auto max-w-3xl px-6 py-16">
        <p className="text-destructive">{error instanceof Error ? error.message : "Erro ao carregar aula."}</p>
        <Link to="/dashboard"><Button variant="link">Voltar</Button></Link>
      </div>
    );
  }

  const { item, session } = data;

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <Link to="/dashboard" className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="mr-1 h-4 w-4" /> Voltar ao cronograma
      </Link>

      <div className="mt-4">
        <div className="flex flex-wrap items-center gap-2">
          {item.tipo === "revisao" ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-warm-amber/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-warm-amber">
              <Repeat className="h-3 w-3" /> Revisão {item.passada}ª passada
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-forest/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-forest">
              <BookOpen className="h-3 w-3" /> Estudo inicial
            </span>
          )}
          <span className="text-xs font-semibold uppercase tracking-widest text-forest">{item.materia}</span>
        </div>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">{item.topico}</h1>
        {item.descricao && <p className="mt-2 text-muted-foreground">{item.descricao}</p>}

        <div className="mt-4 grid gap-3 sm:grid-cols-3 rounded-2xl border border-border bg-surface p-4">
          <div className="flex items-center gap-2 text-sm">
            <Clock className="h-4 w-4 text-deep-blue" />
            <div>
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Tempo</p>
              <p className="font-semibold">{item.duracao_min} min</p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <Brain className="h-4 w-4 text-deep-blue" />
            <div>
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Método</p>
              <p className="font-semibold">Active recall</p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <Coffee className="h-4 w-4 text-deep-blue" />
            <div>
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Pausas</p>
              <p className="font-semibold">5 min a cada 25</p>
            </div>
          </div>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="mt-8">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="aula">Aula</TabsTrigger>
          <TabsTrigger value="apostila">Apostila</TabsTrigger>
          <TabsTrigger value="questoes">
            Questões
            {questionsQ.data && (
              <span className="ml-1.5 rounded-full bg-deep-blue/15 px-1.5 py-0.5 text-[10px] font-bold text-deep-blue">5</span>
            )}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="aula">
          <article className="prose-avanca rounded-2xl border border-border bg-surface p-8 mt-4">
            <ReactMarkdown>{session.aula_markdown ?? ""}</ReactMarkdown>
          </article>
        </TabsContent>

        <TabsContent value="apostila">
          <article className="prose-avanca rounded-2xl border border-border bg-surface p-8 mt-4">
            <div className="mb-6 pb-4 border-b border-border">
              <p className="text-[10px] uppercase tracking-widest font-bold text-muted-foreground">Apostila</p>
              <h2 className="text-2xl font-bold tracking-tight mt-0.5">{item.topico}</h2>
              <p className="text-sm text-muted-foreground mt-1">{item.materia} · {item.vestibular}</p>
            </div>
            <ReactMarkdown>{session.apostila_markdown ?? ""}</ReactMarkdown>
          </article>
        </TabsContent>

        <TabsContent value="questoes">
          <div className="rounded-2xl border border-border bg-surface p-6 mt-4">
            <div className="mb-5 pb-4 border-b border-border">
              <p className="text-[10px] uppercase tracking-widest font-bold text-muted-foreground">Questões</p>
              <h3 className="font-bold mt-0.5">5 questões no estilo {item.vestibular}</h3>
              <p className="text-sm text-muted-foreground">{item.topico}</p>
            </div>

            {questionsQ.isFetching ? (
              <QuestoesSkeleton />
            ) : questionsQ.error ? (
              <div className="text-center py-8">
                <p className="text-destructive text-sm mb-3">Erro ao gerar questões.</p>
                <Button size="sm" variant="outline" onClick={() => questionsQ.refetch()}>Tentar novamente</Button>
              </div>
            ) : questionsQ.data ? (
              <QuestionsList questoes={questionsQ.data.questoes} />
            ) : null}
          </div>
        </TabsContent>
      </Tabs>
    </main>
  );
}

function EstudarSkeleton() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <Skeleton className="h-4 w-40" />
      <div className="mt-4 space-y-3">
        <Skeleton className="h-5 w-24 rounded-full" />
        <Skeleton className="h-9 w-3/4" />
        <Skeleton className="h-4 w-full" />
        <div className="grid gap-3 sm:grid-cols-3 rounded-2xl border p-4">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-12 rounded-lg" />)}
        </div>
      </div>
      <div className="mt-8">
        <Skeleton className="h-10 w-full rounded-lg" />
        <Skeleton className="mt-4 h-96 w-full rounded-2xl" />
      </div>
    </main>
  );
}

function QuestoesSkeleton() {
  return (
    <div className="space-y-6">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="border-l-4 border-border pl-4 space-y-2">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-5 w-full" />
          <Skeleton className="h-4 w-3/4" />
          <div className="mt-3 space-y-2">
            {[0, 1, 2, 3, 4].map((j) => <Skeleton key={j} className="h-10 w-full rounded-lg" />)}
          </div>
        </div>
      ))}
    </div>
  );
}

type Q = {
  id: string;
  enunciado: string;
  alternativas: Array<{ letra: string; texto: string }> | unknown;
  correta: string;
  explicacao: string | null;
};

function QuestionsList({ questoes }: { questoes: Q[] }) {
  return (
    <ol className="space-y-8">
      {questoes.map((q, i) => (
        <QuestionItem key={q.id} q={q} index={i + 1} />
      ))}
    </ol>
  );
}

function QuestionItem({ q, index }: { q: Q; index: number }) {
  const submit = useServerFn(submitAttempt);
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const [resultado, setResultado] = useState<{ acertou: boolean; correta: string; explicacao: string | null } | null>(null);
  const mut = useMutation({
    mutationFn: async (letra: string) => submit({ data: { questionId: q.id, escolhida: letra } }),
    onSuccess: (r) => setResultado(r),
    onError: (e) => toast.error(e instanceof Error ? e.message : "Erro."),
  });

  const alts = Array.isArray(q.alternativas) ? (q.alternativas as Array<{ letra: string; texto: string }>) : [];

  return (
    <li className="border-l-4 border-deep-blue/30 pl-4">
      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Questão {index}</p>
      <div className="mt-1 whitespace-pre-line text-foreground leading-relaxed">{q.enunciado}</div>
      <div className="mt-4 space-y-2">
        {alts.map((a) => {
          const isPicked = escolhida === a.letra;
          const isCorreta = resultado && a.letra === resultado.correta;
          const isWrong = resultado && isPicked && !resultado.acertou;
          return (
            <button
              key={a.letra}
              disabled={!!resultado || mut.isPending}
              onClick={() => { setEscolhida(a.letra); mut.mutate(a.letra); }}
              className={`w-full text-left flex gap-3 rounded-lg border p-3 ${
                isCorreta ? "border-forest bg-mint"
                : isWrong ? "border-destructive bg-destructive/10"
                : isPicked ? "border-deep-blue bg-soft-blue"
                : "border-border hover:border-deep-blue/40"
              }`}
            >
              <span className="font-bold shrink-0">{a.letra}.</span>
              <span className="flex-1">{a.texto}</span>
              {isCorreta && <CheckCircle2 className="h-5 w-5 text-forest shrink-0" />}
              {isWrong && <XCircle className="h-5 w-5 text-destructive shrink-0" />}
            </button>
          );
        })}
      </div>
      {resultado && (
        <div className="mt-4 rounded-lg bg-muted p-4">
          <p className="font-semibold text-sm">
            {resultado.acertou ? "✓ Acertou!" : `✗ A correta é ${resultado.correta}.`}
          </p>
          {q.explicacao && <p className="mt-2 text-sm text-muted-foreground whitespace-pre-line">{q.explicacao}</p>}
        </div>
      )}
    </li>
  );
}
