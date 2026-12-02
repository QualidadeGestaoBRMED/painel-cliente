import "server-only";

import { copsoq } from "@/src/fontes/copsoq";
import { pipefy } from "@/src/fontes/pipefy";
import { escopoDe, type Escopo } from "@/src/modulos/acesso/servidor";
import { analisarGrupo, CAMPOS_LIDOS, painelDaAnalise, recortarUnidades, type AnaliseDoGrupo } from "@/src/modulos/painel/dominio/montagem";
import { notificacoesDoPainel } from "@/src/modulos/painel/dominio/notificacoes";
import { notificacoesLidas } from "@/src/modulos/painel/repositorio";
import type { ClienteNotificacao, ClientePainel, ClienteUnidade } from "@/src/modulos/painel/tipos";
import { regras } from "@/src/modulos/regras/servidor";

// Análise de um grupo: snapshot do Pipefy, avaliações do COPSOQ e regras do sistema. É a base do painel
// e da auditoria.
export async function analiseDoGrupo(grupoNome: string, grupoId: string): Promise<AnaliseDoGrupo> {
  const [snapshot, avaliacoes, vigentes] = await Promise.all([
    pipefy.grupo(grupoNome, CAMPOS_LIDOS),
    copsoq.avaliacoes(grupoId),
    regras(),
  ]);
  return analisarGrupo({ ...snapshot, avaliacoes, emailsDeTeste: vigentes.emailsDeTeste, grupo: grupoNome });
}

export async function painelDoGrupo(grupoNome: string, grupoId: string): Promise<ClientePainel> {
  return painelDaAnalise(await analiseDoGrupo(grupoNome, grupoId));
}

// Painel recortado no servidor: o navegador nunca recebe unidade fora do escopo.
export async function painelDoEscopo(escopo: Escopo): Promise<ClientePainel> {
  return recortarUnidades(await painelDoGrupo(escopo.grupoNome, escopo.grupoId), escopo.unidades);
}

function idsDasPesquisas(unidade: ClienteUnidade): string[] {
  return [unidade.pesquisaEmColeta, ...unidade.servicos.map((servico) => servico.pesquisa)].flatMap((pesquisa) =>
    pesquisa ? [pesquisa.id] : [],
  );
}

// A pesquisa (avaliação do COPSOQ) pertence a uma unidade que o e-mail vê? Toda rota que recebe um
// id de pesquisa confere isto antes de ir ao COPSOQ.
export async function podeVerPesquisa(email: string, avaliacaoId: string): Promise<boolean> {
  for (const escopo of await escopoDe(email)) {
    const painel = await painelDoEscopo(escopo);
    if (painel.unidades.some((unidade) => idsDasPesquisas(unidade).includes(avaliacaoId))) return true;
  }
  return false;
}

// Sino do e-mail num grupo: quórum atingido nas unidades que ele vê, com o que já foi lido.
export async function notificacoesDoEscopo(email: string, escopo: Escopo): Promise<ClienteNotificacao[]> {
  const [painel, avaliacoes, vigentes] = await Promise.all([painelDoEscopo(escopo), copsoq.avaliacoes(escopo.grupoId), regras()]);
  const notificacoes = notificacoesDoPainel(
    painel,
    new Map([...avaliacoes].map(([id, avaliacao]) => [id, avaliacao.quorumEm])),
    Date.now(),
    vigentes.janelaDoSinoDias,
  );
  const lidas = await notificacoesLidas(email, notificacoes.map((item) => item.id));
  return notificacoes.map((item) => ({ ...item, lida: lidas.has(item.id) }));
}
