import "server-only";

// Id da Jornada (uuid de solicitação ou demanda). Barra o resto antes de montar a URL do back.
export function parseJornadaId(value: string | null | undefined): string | null {
  const id = String(value ?? "").trim();
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) ? id : null;
}

// Agendamentos que a ST gerencia pelo painel, no nome que a Jornada usa na rota.
const AGENDAMENTOS = { visita: "visit", apresentacao: "presentation" } as const;

export function parseAgendamento(value: string | null | undefined): "visit" | "presentation" | null {
  return AGENDAMENTOS[value as keyof typeof AGENDAMENTOS] ?? null;
}
