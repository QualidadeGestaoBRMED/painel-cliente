import type { ClienteNotificacao, ClientePainel } from "@/src/modulos/painel/tipos";

// Só entra no sino o quórum atingido dentro da janela (regra do sistema, 30 dias por padrão): sem esse
// corte, o primeiro acesso de um cliente antigo abriria com todas as pesquisas que ele já fechou.
// Quórum atingido em cada pesquisa das unidades do painel. A data vem do COPSOQ
// (`quorum_reached_at`, por avaliação); pesquisa que o COPSOQ não conhece pelo grupo (as anteriores
// ao cadastro do cliente nele) usa o fim da coleta no snapshot. Sem data nenhuma, não notifica.
export function notificacoesDoPainel(
  painel: ClientePainel,
  atingidoEm: Map<string, string | null>,
  agora = Date.now(),
  janelaDias = 30,
): Array<Omit<ClienteNotificacao, "lida">> {
  const janelaMs = janelaDias * 86_400_000;
  const notificacoes: Array<Omit<ClienteNotificacao, "lida">> = [];
  for (const unidade of painel.unidades) {
    const pesquisas = new Map(
      [unidade.pesquisaEmColeta, ...unidade.servicos.map((servico) => servico.pesquisa)].flatMap((pesquisa) =>
        pesquisa ? [[pesquisa.id, pesquisa] as const] : [],
      ),
    );
    for (const pesquisa of pesquisas.values()) {
      const em = atingidoEm.has(pesquisa.id)
        ? atingidoEm.get(pesquisa.id)
        : pesquisa.quorum?.atingido
          ? unidade.jornada.quorumEm
          : null;
      if (!em || agora - new Date(em).getTime() > janelaMs) continue;
      notificacoes.push({ id: `quorum:${pesquisa.id}`, tipo: "quorum", unidadeId: unidade.id, unidade: unidade.nome, em });
    }
  }
  return notificacoes.sort((a, b) => b.em.localeCompare(a.em));
}
