import type { ClienteQuorum } from "@/src/modulos/painel/tipos";
import type { QuorumData } from "@/src/fontes/pipefy/tipos";

const collator = new Intl.Collator("pt-BR", { numeric: true, sensitivity: "base" });

// Quórum por GHE e setor, do COPSOQ (`status-quorum?agrupamento=por_ghe_setor`) ou da cópia no
// snapshot, que tem a mesma forma. O quórum só fecha com todo setor no próprio mínimo: cada setor
// conta respostas até o mínimo dele, e resposta a mais num setor não cobre outro.
// Sem GHE nem meta (convites ainda não carregados) não há o que mostrar: `null`, "aguardando respostas".
export function quorumDoCopsoq(data: QuorumData): ClienteQuorum | null {
  let consideradas = 0;
  const ghes = Object.entries(data.respostas_por_ghe ?? {}).map(([nome, ghe]) => {
    const setores = ghe.setores ?? [];
    const meta = setores.reduce((acc, setor) => acc + (setor.minimo_requerido || 0), 0);
    consideradas += setores.reduce((acc, setor) => acc + Math.min(setor.respostas || 0, setor.minimo_requerido || 0), 0);
    return {
      nome,
      setores: [...new Set(setores.map((setor) => setor.setor?.trim()).filter(Boolean))],
      respostas: setores.reduce((acc, setor) => acc + (setor.respostas || 0), 0),
      meta,
      colaboradores: setores.reduce((acc, setor) => acc + (setor.total_colaboradores || 0), 0),
      atingido: setores.length > 0 && setores.every((setor) => setor.quorum_atingido),
    };
  });
  const necessarias = ghes.reduce((acc, ghe) => acc + ghe.meta, 0);
  if (necessarias === 0) return null;
  return {
    atingido: Boolean(data.quorum_atingido),
    percentual: Math.min(100, Math.round((consideradas / necessarias) * 100)),
    respostasConsideradas: consideradas,
    respostasNecessarias: necessarias,
    totalRespostas: data.total_respostas ?? 0,
    totalColaboradores: data.total_vidas ?? 0,
    ghes: ghes.sort((a, b) => collator.compare(a.nome, b.nome)),
  };
}
