// Permissões que o superadmin marca para cada pessoa do operacional (as chaves da Jornada).
export type Permissao =
  | "view"
  | "requests"
  | "schedules"
  | "visit_report"
  | "questionnaire_report"
  | "aep"
  | "questionnaire"
  | "participants"
  | "reminders"
  | "demands"
  | "attachments";

export type Acesso = { papel: "superadmin" | "operacional" | "nenhum"; permissoes: Permissao[] };

export const PERMISSOES: Array<{ chave: Permissao; rotulo: string; descricao: string }> = [
  { chave: "view", rotulo: "Ver o operacional", descricao: "Kanban, demandas e histórico, só leitura" },
  { chave: "requests", rotulo: "Solicitações", descricao: "Aprovar e recusar pedidos de avaliação" },
  { chave: "schedules", rotulo: "Agendas", descricao: "Sugerir datas, marcar realizada, cancelar visita, sem apresentação" },
  { chave: "visit_report", rotulo: "Relatório da visita", descricao: "Anexar o relatório da visita" },
  { chave: "questionnaire_report", rotulo: "Relatório do questionário", descricao: "Anexar o relatório do questionário" },
  { chave: "aep", rotulo: "AEP", descricao: "Anexar a AEP pronta" },
  { chave: "questionnaire", rotulo: "Questionário", descricao: "Encerrar, reabrir e finalizar a coleta; tentar de novo no COPSOQ" },
  { chave: "participants", rotulo: "Participantes", descricao: "Ver dados pessoais, cadastrar, editar e desativar" },
  { chave: "reminders", rotulo: "Reenvio", descricao: "Reenviar o questionário, individual e em lote" },
  { chave: "demands", rotulo: "Demandas", descricao: "Arquivar, desarquivar e excluir" },
  { chave: "attachments", rotulo: "Anexos livres", descricao: "Adicionar e remover anexos" },
];

export function podeNo(acesso: Acesso | null | undefined, permissao: Permissao): boolean {
  if (!acesso) return false;
  return acesso.papel === "superadmin" || acesso.permissoes.includes(permissao);
}
