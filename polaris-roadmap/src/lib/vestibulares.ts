// Datas dos vestibulares e helpers de countdown.
// Estendível: adicione novas chaves para suportar mais vestibulares.

export type VestibularKey = "ENEM_2026" | "UERJ_2027_QE1";

export interface VestibularInfo {
  key: VestibularKey;
  nome: string;
  descricaoCurta: string;
  // Primeira data de aplicação (usada para countdown).
  dataProva: string; // ISO yyyy-mm-dd
  banca: string;
  formatoQuestoes: "multipla_escolha" | "mista";
}

export const VESTIBULARES: Record<VestibularKey, VestibularInfo> = {
  ENEM_2026: {
    key: "ENEM_2026",
    nome: "ENEM 2026",
    descricaoCurta: "Exame Nacional do Ensino Médio",
    dataProva: "2026-11-08",
    banca: "INEP/ENEM",
    formatoQuestoes: "multipla_escolha",
  },
  UERJ_2027_QE1: {
    key: "UERJ_2027_QE1",
    nome: "UERJ 2027 — 1º EQ",
    descricaoCurta: "Primeiro Exame de Qualificação — UERJ",
    // 1º Exame de Qualificação da UERJ — tradicionalmente em setembro.
    dataProva: "2026-09-13",
    banca: "UERJ",
    formatoQuestoes: "mista",
  },
};

export function diasRestantes(isoDate: string, base?: Date): number {
  const now = base ?? new Date();
  const target = new Date(`${isoDate}T00:00:00`);
  const ms = target.getTime() - now.getTime();
  return Math.max(0, Math.ceil(ms / (1000 * 60 * 60 * 24)));
}

export function proximaVestibularInfo(
  selecionados: string[],
  base?: Date,
): VestibularInfo | null {
  const lista = selecionados
    .map((k) => VESTIBULARES[k as VestibularKey])
    .filter((v): v is VestibularInfo => Boolean(v))
    .sort((a, b) => a.dataProva.localeCompare(b.dataProva));
  const now = base ?? new Date();
  const futuros = lista.filter((v) => new Date(`${v.dataProva}T00:00:00`) >= now);
  return futuros[0] ?? lista[0] ?? null;
}

export const MATERIAS = [
  "Matemática",
  "Linguagens e Códigos",
  "Redação",
  "Ciências da Natureza",
  "Ciências Humanas",
] as const;

export type Materia = (typeof MATERIAS)[number];

export function inicioDaSemana(base?: Date): Date {
  const d = new Date(base ?? new Date());
  const day = d.getDay(); // 0 = domingo
  const diff = (day === 0 ? -6 : 1 - day);
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}
