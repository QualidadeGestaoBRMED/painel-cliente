import type { ClienteQuorum, ClienteSetor } from "@/src/modulos/painel/tipos";
import type { QuorumData, QuorumPorSetor } from "@/src/fontes/copsoq/tipos";

const collator = new Intl.Collator("pt-BR", { numeric: true, sensitivity: "base" });

// Quórum da AEP, por GHE, do COPSOQ ao vivo (`status-quorum?agrupamento=por_ghe`). O quórum fecha quando
// cada GHE chega ao próprio mínimo: cada GHE conta respostas até o mínimo dele, e resposta a mais num
// GHE não cobre outro. Se o GHE atingiu, vem do próprio COPSOQ.
// Sem GHE nem meta (convites ainda não carregados) não há o que mostrar: `null`, "aguardando respostas".
export function quorumDoCopsoq(data: QuorumData): ClienteQuorum | null {
  const ghes = Object.entries(data.respostas_por_ghe ?? {}).map(([nome, ghe]) => ({
    nome,
    respostas: ghe.respostas || 0,
    meta: ghe.minimo_requerido || 0,
    colaboradores: ghe.total_colaboradores || 0,
    atingido: Boolean(ghe.quorum_atingido),
  }));
  const necessarias = ghes.reduce((acc, ghe) => acc + ghe.meta, 0);
  if (necessarias === 0) return null;
  const consideradas = ghes.reduce((acc, ghe) => acc + Math.min(ghe.respostas, ghe.meta), 0);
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

// Setores de cada GHE com respostas sobre o total do setor, em ordem de nome. Só para mostrar: o quórum
// é por GHE. Setor sem nome (ou com o nome do próprio GHE) aparece como "Sem setor".
export function setoresPorGhe(data: QuorumPorSetor): Record<string, ClienteSetor[]> {
  return Object.fromEntries(
    Object.entries(data.respostas_por_ghe ?? {}).map(([ghe, { setores }]) => [
      ghe,
      (setores ?? [])
        .map((setor) => ({
          nome: setor.setor?.trim() && setor.setor.trim() !== ghe ? setor.setor.trim() : "Sem setor",
          respostas: setor.respostas || 0,
          colaboradores: setor.total_colaboradores || 0,
        }))
        .sort((a, b) => collator.compare(a.nome, b.nome)),
    ]),
  );
}

