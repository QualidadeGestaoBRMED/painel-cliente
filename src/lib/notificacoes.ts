import "server-only";

import { notificacoesDoPainel } from "@/src/core/services/cliente-notificacoes.service";
import { notificacoesLidas } from "@/src/data/acessos.data";
import { painelDoEscopo, type Escopo } from "@/src/lib/acesso";
import { avaliacoesDoGrupo } from "@/src/lib/copsoq-api";
import type { ClienteNotificacao } from "@/src/types/cliente";

// Sino do e-mail num grupo: quórum atingido nas unidades que ele vê, com o que já foi lido.
export async function notificacoesDoEscopo(email: string, escopo: Escopo): Promise<ClienteNotificacao[]> {
  const [painel, avaliacoes] = await Promise.all([
    painelDoEscopo(escopo),
    // Sem o COPSOQ fica o que o snapshot tem.
    avaliacoesDoGrupo(escopo.grupoId).catch(() => []),
  ]);
  const notificacoes = notificacoesDoPainel(
    painel,
    new Map(avaliacoes.map((item) => [String(item.avaliacao_id), item.quorum_reached_at])),
  );
  const lidas = await notificacoesLidas(email, notificacoes.map((item) => item.id));
  return notificacoes.map((item) => ({ ...item, lida: lidas.has(item.id) }));
}
