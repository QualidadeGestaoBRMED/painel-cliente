import "server-only";

import { isNr1JourneyTag } from "@/src/core/services/nr1-journey.service";
import { normalizeText } from "@/src/core/utils/normalize";
import { avaliacoesDoGrupo } from "@/src/lib/copsoq-api";
import { gruposDasPesquisas, gruposDoSnapshot } from "@/src/data/snapshot.data";

// Grupos com jornada NR-01 no snapshot: os que podem ser ligados a um grupo_id.
export async function gruposNr1DoSnapshot(): Promise<string[]> {
  const grupos = new Set((await gruposDoSnapshot()).filter(isNr1JourneyTag).map((linha) => linha.grupo.trim()));
  return [...grupos].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

// O snapshot não guarda o grupo_id do BR NET, só o nome do grupo. A ponte é o COPSOQ: as avaliações
// do grupo (`/avaliacoes?group_id=`) são cards de pesquisa do snapshot, e o grupo desses cards é o
// grupo procurado. Sem pesquisa em comum, tenta o nome que o COPSOQ tem para o grupo.
export async function resolverGrupo(grupoId: string) {
  const avaliacoes = await avaliacoesDoGrupo(grupoId);
  const nomeCopsoq = avaliacoes[0]?.group_name ?? null;
  const pelasPesquisas = await gruposDasPesquisas(avaliacoes.map((item) => String(item.avaliacao_id)));
  if (pelasPesquisas.length === 1) return { nomeCopsoq, grupoSnapshot: pelasPesquisas[0], candidatos: pelasPesquisas };

  const grupos = await gruposNr1DoSnapshot();
  const pelonome = nomeCopsoq ? grupos.filter((grupo) => normalizeText(grupo) === normalizeText(nomeCopsoq)) : [];
  const candidatos = pelasPesquisas.length > 1 ? pelasPesquisas : pelonome;
  return { nomeCopsoq, grupoSnapshot: candidatos.length === 1 ? candidatos[0] : null, candidatos };
}

export function emailValido(valor: unknown): valor is string {
  return typeof valor === "string" && valor.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor);
}

export function grupoIdValido(valor: unknown): valor is string {
  return typeof valor === "string" && /^\d{1,12}$/.test(valor);
}
