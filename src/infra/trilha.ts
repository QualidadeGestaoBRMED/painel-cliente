import "server-only";

import { db } from "@/src/infra/db";
import { log } from "@/src/infra/log";
import type { ContextoDaRequisicao } from "@/src/infra/requisicao";

// Trilha de auditoria (tabela audit_events): cada evento de segurança vai ao banco e ao log, com IP,
// navegador e request id. Falhar ao gravar não derruba a ação do usuário: vira erro no log.
export type Evento = {
  acao: string;
  email?: string | null;
  alvo?: string | null;
  detalhes?: Record<string, unknown>;
};

export async function registrarEvento(evento: Evento, ctx: ContextoDaRequisicao): Promise<void> {
  const dados = { email: evento.email ?? null, alvo: evento.alvo ?? null, ...evento.detalhes, ...ctx };
  log.info(evento.acao, dados);
  try {
    await db().query(
      `insert into audit_events (action, actor_email, ip, user_agent, request_id, target, details)
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [evento.acao, evento.email ?? null, ctx.ip, ctx.userAgent, ctx.requestId, evento.alvo ?? null, evento.detalhes ?? {}],
    );
  } catch (erro) {
    log.error("trilha.falha_ao_gravar", { ...dados, acaoOriginal: evento.acao, erro });
  }
}
