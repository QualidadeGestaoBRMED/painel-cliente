import "server-only";

import { cache } from "react";

import { buildClientePainel, recortarUnidades } from "@/src/core/services/cliente-painel.service";
import { acessosDoEmail, listarGrupos } from "@/src/data/acessos.data";
import { avaliacoesParaAJornada } from "@/src/lib/copsoq-api";
import { snapshotDoGrupo } from "@/src/data/snapshot.data";
import type { ClientePainel, ClienteUnidade } from "@/src/types/cliente";

// Admin é quem está em ALLOWED_EMAILS_NR_01 (a mesma lista do painel-copsoq): vê todos os grupos
// cadastrados e é o único que entra na aba Admin. Os demais veem só os grupos e as unidades em que
// foram cadastrados; sem cadastro, nada.
export function ehAdmin(email: string | null | undefined): boolean {
  const alvo = String(email ?? "").trim().toLowerCase();
  if (!alvo) return false;
  return (process.env.ALLOWED_EMAILS_NR_01 ?? "")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .includes(alvo);
}

// Um grupo que o e-mail pode ver. `unidades` vazio: todas as unidades do grupo.
export type Escopo = { grupoId: string; grupoNome: string; unidades: string[] };

export const escopoDe = cache(async (email: string): Promise<Escopo[]> => {
  const grupos = await listarGrupos();
  if (ehAdmin(email)) return grupos.map(({ grupoId, grupoNome }) => ({ grupoId, grupoNome, unidades: [] }));
  const porId = new Map(grupos.map((grupo) => [grupo.grupoId, grupo.grupoNome]));
  return (await acessosDoEmail(email.toLowerCase())).flatMap(({ grupoId, unidades }) => {
    const grupoNome = porId.get(grupoId);
    return grupoNome ? [{ grupoId, grupoNome, unidades }] : [];
  });
});

// Painel de todo o grupo: snapshot do Pipefy e avaliações do COPSOQ.
export async function painelDoGrupo(grupoNome: string, grupoId: string): Promise<ClientePainel> {
  const [{ rows, pesquisaItems, cards, atualizadoEm }, avaliacoes] = await Promise.all([
    snapshotDoGrupo(grupoNome),
    avaliacoesParaAJornada(grupoId),
  ]);
  return buildClientePainel({ rows, pesquisaItems, cards, avaliacoes, grupo: grupoNome, atualizadoEm });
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
