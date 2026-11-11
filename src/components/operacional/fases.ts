import type { ClienteUnidade, OperacionalFase, OperacionalQuestionario } from "@/src/types/cliente";

// Fases do operacional, na ordem do processo. "Concluída" sai do kanban (lista Concluídas).
export type QuemFase = "brmed" | "psicologia" | "cliente";

export const FASES: Array<{ id: Exclude<OperacionalFase, "concluida">; label: string; quem: QuemFase; descricao: string }> = [
  { id: "triagem_st", label: "Triagem ST", quem: "brmed", descricao: "A ST decide se há visita." },
  { id: "visita_tecnica", label: "Visita técnica", quem: "brmed", descricao: "Sugerir datas ou realizar a visita marcada." },
  { id: "em_elaboracao", label: "Em elaboração", quem: "brmed", descricao: "A ST escreve o relatório da visita ou a AEP." },
  { id: "com_psicologia", label: "Com psicologia", quem: "psicologia", descricao: "Coleta encerrada: a psicologia faz o relatório do questionário." },
  { id: "apresentacao", label: "Apresentação", quem: "brmed", descricao: "AEP pronta: sugerir datas ou apresentar." },
  { id: "com_cliente", label: "Com cliente", quem: "cliente", descricao: "Nada a fazer pela BR MED: o cliente age." },
];

export const COR_FASE: Record<QuemFase, { ponto: string; selo: string }> = {
  brmed: { ponto: "bg-[#007891]", selo: "bg-[#007891]/10 text-[#00627A]" },
  psicologia: { ponto: "bg-[#6B5CA5]", selo: "bg-[#6B5CA5]/12 text-[#54468A]" },
  cliente: { ponto: "bg-[#CC851E]", selo: "bg-[#CC851E]/15 text-[#A05E1E]" },
};

export const QUESTIONARIO_LABEL: Record<OperacionalQuestionario, string> = {
  agendado: "Agendado",
  em_coleta: "Em coleta",
  em_analise: "Em análise",
  finalizado: "Finalizado",
  arquivado: "Arquivado",
};

// Projeção antiga (sem `fase`) cai em "Com cliente" só para não sumir da tela; o rebuild das homes resolve.
export function faseDe(unidade: ClienteUnidade): OperacionalFase {
  return unidade.jornada.fase ?? "com_cliente";
}

// Em elaboração, o que a ST está escrevendo agora.
export const ELABORACAO_LABEL: Record<"relatorio_visita" | "aep", string> = {
  relatorio_visita: "Relatório da visita",
  aep: "AEP",
};

export function metaDaFase(fase: OperacionalFase) {
  return FASES.find((item) => item.id === fase) ?? null;
}
