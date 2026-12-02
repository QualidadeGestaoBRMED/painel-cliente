import "server-only";

import { pipefy } from "@/src/fontes/pipefy";
import { listarGrupos } from "@/src/modulos/acesso/repositorio";
import { auditarGrupo, saudeDosDados, type Achado, type Gravidade } from "@/src/modulos/auditoria/dominio";
import { analiseDoGrupo } from "@/src/modulos/painel/servidor";
import { regras } from "@/src/modulos/regras/servidor";

export type ResumoDoGrupo = { grupoId: string; grupoNome: string; contagem: Record<Gravidade, number>; falhou: boolean };

export type Auditoria = {
  geradaEm: string;
  snapshotEm: string | null;
  saude: Achado[];
  grupos: ResumoDoGrupo[];
  achados: Achado[];
};

// Auditoria dos grupos cadastrados (só eles têm grupo_id para conferir o COPSOQ). Um grupo que falhar
// ao ler não derruba os outros: aparece marcado.
export async function auditoria(agora = Date.now()): Promise<Auditoria> {
  const [grupos, vigentes, snapshotEm] = await Promise.all([listarGrupos(), regras(), pipefy.atualizadoEm()]);
  const lidos = await Promise.all(
    grupos.map(async (grupo) => {
      try {
        return { grupo, analise: await analiseDoGrupo(grupo.grupoNome, grupo.grupoId) };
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
    achados,
  };
}
