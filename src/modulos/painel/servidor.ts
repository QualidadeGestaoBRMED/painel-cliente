import "server-only";

import { copsoq } from "@/src/fontes/copsoq";
import { pipefy } from "@/src/fontes/pipefy";
import type { EmpresaBrNet } from "@/src/fontes/pipefy/tipos";
import { escopoDe, type Escopo } from "@/src/modulos/acesso/servidor";
import { analisarGrupo, CAMPOS_LIDOS, painelDaAnalise, recortarUnidades, type AnaliseDoGrupo } from "@/src/modulos/painel/dominio/montagem";
import { isNr1JourneyTag } from "@/src/modulos/painel/dominio/nr1";
import { notificacoesDoPainel } from "@/src/modulos/painel/dominio/notificacoes";
import { notificacoesLidas } from "@/src/modulos/painel/repositorio";
import type { ClienteNotificacao, ClientePainel, ClienteUnidade } from "@/src/modulos/painel/tipos";
import { regras } from "@/src/modulos/regras/servidor";

export type PaiNr1 = { pai: string; empresa: EmpresaBrNet | null };

// Cards pai com jornada NR-01 no snapshot e a empresa do BR NET de cada um (o grupo vem dela).
export async function paisNr1(): Promise<PaiNr1[]> {
  const pais = [...new Set((await pipefy.pais()).filter(isNr1JourneyTag).map((linha) => linha.pai))];
  const empresas = await pipefy.empresas(pais);
  return pais.map((pai) => ({ pai, empresa: empresas.get(pai) ?? null }));
}

// Grupos do BR NET com jornada NR-01, com quantas demandas (cards pai) cada um tem.
export async function gruposDoBrNet(): Promise<Array<{ grupoId: string; grupoNome: string; demandas: number }>> {
  const grupos = new Map<string, { grupoId: string; grupoNome: string; demandas: number }>();
  for (const { empresa } of await paisNr1()) {
    if (!empresa?.grupoId) continue;
    const grupo = grupos.get(empresa.grupoId) ?? { grupoId: empresa.grupoId, grupoNome: empresa.grupoNome ?? empresa.grupoId, demandas: 0 };
    grupo.demandas += 1;
    grupos.set(empresa.grupoId, grupo);
  }
  return [...grupos.values()].sort((a, b) => a.grupoNome.localeCompare(b.grupoNome, "pt-BR"));
}

// Análise de um grupo do BR NET: as demandas cujo card pai é de uma empresa do grupo, com o snapshot do
// Pipefy e as avaliações e o quórum do COPSOQ ao vivo. É a base do painel e da auditoria.
export async function analiseDoGrupo(grupoId: string): Promise<AnaliseDoGrupo> {
  const doGrupo = (await paisNr1()).filter((item) => item.empresa?.grupoId === grupoId);
  const grupoNome = doGrupo.find((item) => item.empresa?.grupoNome)?.empresa?.grupoNome ?? grupoId;
  const [snapshot, avaliacoes] = await Promise.all([
    pipefy.dosPais(doGrupo.map((item) => item.pai), CAMPOS_LIDOS),
    copsoq.avaliacoes(grupoId),
  ]);
  // Quórum sempre do COPSOQ ao vivo, para toda pesquisa do grupo que o COPSOQ conhece e já foi aberta
  // (agendada ainda não tem resposta).
  const comQuorum = snapshot.pesquisaItems
    .map((item) => item.id)
    .filter((id) => {
      const avaliacao = avaliacoes.get(id);
      return avaliacao && avaliacao.status !== "agendada";
    });
  const quoruns = await copsoq.quoruns(comQuorum);
  return analisarGrupo({
    ...snapshot,
    empresas: new Map(doGrupo.map((item) => [item.pai, item.empresa])),
    avaliacoes,
    quoruns,
    grupo: grupoNome,
  });
}

export async function painelDoGrupo(grupoId: string): Promise<ClientePainel> {
  return painelDaAnalise(await analiseDoGrupo(grupoId));
}

// Painel recortado no servidor: o navegador nunca recebe unidade fora do escopo.
export async function painelDoEscopo(escopo: Escopo): Promise<ClientePainel> {
  return recortarUnidades(await painelDoGrupo(escopo.grupoId), escopo.empresas);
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
