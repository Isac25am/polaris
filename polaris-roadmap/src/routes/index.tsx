import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { VESTIBULARES, diasRestantes } from "@/lib/vestibulares";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Polaris Roadmap — Sua aprovação começa aqui" },
      { name: "description", content: "Preparação gratuita, personalizada por IA, para o ENEM e a UERJ. Para alunos de escola pública que querem ir longe." },
      { property: "og:title", content: "Polaris Roadmap" },
      { property: "og:description", content: "Preparação gratuita com IA para ENEM e UERJ." },
    ],
  }),
  component: Landing,
});

function Landing() {
  const enem = VESTIBULARES.ENEM_2026;
  const uerj = VESTIBULARES.UERJ_2027_QE1;

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border-subtle">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
          <div className="flex items-center gap-2">
            <div className="h-7 w-7 rounded-full bg-gradient-to-br from-deep-blue to-forest" />
            <span className="text-lg font-bold tracking-tight">Polaris Roadmap</span>
          </div>
          <nav className="flex items-center gap-3">
            <Link to="/auth" className="text-sm font-medium text-muted-foreground hover:text-foreground">Entrar</Link>
            <Link to="/auth"><Button size="sm">Começar de graça</Button></Link>
          </nav>
        </div>
      </header>

      <main>
        <section className="mx-auto max-w-6xl px-6 pt-20 pb-16">
          <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-forest">
            Seu norte nos estudos
          </p>
          <h1 className="max-w-3xl text-5xl font-bold leading-[1.1] tracking-tight text-foreground md:text-6xl">
            A preparação que você merece para o <span className="text-deep-blue">ENEM</span> e a <span className="text-forest">UERJ</span>.
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-relaxed text-muted-foreground">
            Polaris Roadmap é um tutor com inteligência artificial que monta seu cronograma,
            ensina cada tópico, gera questões no estilo da sua banca e te mostra
            exatamente onde melhorar. Sem cobrar nada.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link to="/auth"><Button size="lg">Criar conta gratuita</Button></Link>
            <span className="text-sm text-muted-foreground">Leva menos de 1 minuto</span>
          </div>

          <div className="mt-16 grid gap-4 md:grid-cols-2">
            <CountdownCard nome={enem.nome} dias={diasRestantes(enem.dataProva)} cor="text-deep-blue" />
            <CountdownCard nome={uerj.nome} dias={diasRestantes(uerj.dataProva)} cor="text-forest" />
          </div>
        </section>

        <section className="border-t border-border-subtle bg-surface">
          <div className="mx-auto grid max-w-6xl gap-12 px-6 py-20 md:grid-cols-3">
            <Feature
              titulo="Cronograma feito para você"
              texto="Conta quanto tempo tem por dia e a IA monta a semana inteira, focando no que cai mais e no que você erra mais."
            />
            <Feature
              titulo="Aula + apostila + questões"
              texto="Cada bloco vem com explicação didática, material de aprofundamento e questões inéditas no estilo da banca."
            />
            <Feature
              titulo="Relatório de evolução"
              texto="A IA analisa onde você trava e gera um plano de recuperação personalizado em texto, com foco nas próximas semanas."
            />
          </div>
        </section>

        <section className="mx-auto max-w-3xl px-6 py-24 text-center">
          <h2 className="text-3xl font-bold tracking-tight">Comece hoje. Sua vaga te espera.</h2>
          <p className="mt-4 text-muted-foreground">
            Mais de 1 milhão de estudantes de escola pública prestam ENEM todo ano.
            Você não tem que fazer isso sozinho.
          </p>
          <div className="mt-8">
            <Link to="/auth"><Button size="lg">Entrar no Polaris Roadmap</Button></Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-border-subtle">
        <div className="mx-auto max-w-6xl px-6 py-8 text-sm text-muted-foreground">
          Polaris Roadmap · feito com cuidado para alunos da rede pública.
        </div>
      </footer>
    </div>
  );
}

function CountdownCard({ nome, dias, cor }: { nome: string; dias: number; cor: string }) {
  // Evita hydration mismatch: só calcula no cliente (dependente de Date.now()).
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return (
    <div className="rounded-2xl border border-border bg-surface p-6">
      <p className="text-sm font-medium text-muted-foreground">Faltam para o</p>
      <p className="text-base font-semibold text-foreground">{nome}</p>
      <p className={`mt-3 text-5xl font-bold tracking-tight ${cor}`} suppressHydrationWarning>
        {mounted ? dias : "—"}<span className="ml-2 text-base font-medium text-muted-foreground">dias</span>
      </p>
    </div>
  );
}

function Feature({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <div>
      <h3 className="text-lg font-bold tracking-tight">{titulo}</h3>
      <p className="mt-2 text-muted-foreground leading-relaxed">{texto}</p>
    </div>
  );
}
