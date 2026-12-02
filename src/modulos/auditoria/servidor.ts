import "server-only";

import { pipefy } from "@/src/fontes/pipefy";
import { listarGrupos } from "@/src/modulos/acesso/repositorio";
import { auditarGrupo, demandasSemGrupo, saudeDosDados, type Achado, type Gravidade } from "@/src/modulos/auditoria/dominio";
import { CAMPO } from "@/src/modulos/painel/dominio/aep-fatos";
import { analiseDoGrupo, paisNr1, type PaiNr1 } from "@/src/modulos/painel/servidor";
import { regras } from "@/src/modulos/regras/servidor";

// Demandas NR-01 sem grupo do BR NET, com o solicitante do card pai (para separar os testes).
async function semGrupo(pais: PaiNr1[]) {
  const sem = pais.filter((item) => !item.empresa?.grupoId);
  const { cards } = await pipefy.dosPais(sem.map((item) => item.pai), [CAMPO.emailDoSolicitante]);
  return sem.map((item) => ({
    pai: item.pai,
    temEmpresa: Boolean(item.empresa),
    solicitante: cards[item.pai]?.campos[CAMPO.emailDoSolicitante]?.valor.trim().toLowerCase() || null,
  }));
}

export type ResumoDoGrupo = { grupoId: string; grupoNome: string; contagem: Record<Gravidade, number>; falhou: boolean };

export type Auditoria = {
  geradaEm: string;
  snapshotEm: string | null;
  saude: Achado[];
  grupos: ResumoDoGrupo[];
  achados: Achado[];
};

// Auditoria dos grupos liberados no painel, mais as demandas NR-01 que não caem em grupo nenhum. Um
// grupo que falhar ao ler não derruba os outros: aparece marcado.
export async function auditoria(agora = Date.now()): Promise<Auditoria> {
  const [grupos, vigentes, snapshotEm, pais] = await Promise.all([listarGrupos(), regras(), pipefy.atualizadoEm(), paisNr1()]);
  const lidos = await Promise.all(
    grupos.map(async (grupo) => {
      try {
        return { grupo, analise: await analiseDoGrupo(grupo.grupoId) };
      } catch (error) {
        console.error(`[auditoria] grupo ${grupo.grupoId} falhou`, error);
        return { grupo, analise: null };
      }
    }),
  );

  const achados: Achado[] = [];
  const resumo: ResumoDoGrupo[] = lidos.map(({ grupo, analise }) => {
    const doGrupo = analise ? auditarGrupo(analise, vigentes, agora) : [];
    achados.push(...doGrupo);
    const contagem = { erro: 0, pendencia: 0, teste: 0 };
    for (const achado of doGrupo) contagem[achado.gravidade] += 1;
    return { grupoId: grupo.grupoId, grupoNome: grupo.grupoNome, contagem, falhou: !analise };
  });

  return {
    geradaEm: new Date(agora).toISOString(),
    snapshotEm,
    saude: saudeDosDados({ atualizadoEm: snapshotEm, analises: lidos.flatMap(({ analise }) => (analise ? [analise] : [])) }, vigentes, agora),
    grupos: resumo,
    // Demandas sem grupo do BR NET não são de nenhum grupo cadastrado, mas são problema de todos.
    achados: [...demandasSemGrupo(await semGrupo(pais), vigentes), ...achados],
  };
}
