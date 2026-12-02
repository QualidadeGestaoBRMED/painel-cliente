import { normalizeText } from "@/src/compartilhado/normalize";
import type { DashboardRow } from "@/src/fontes/pipefy/tipos";

// Recorte de "jornada NR-01" compartilhado entre o painel interno e o painel do
// cliente: as duas telas precisam enxergar as mesmas jornadas, uma por card raiz.

const normalizedTags = (row: Pick<DashboardRow, "etiqueta">) =>
  (row.etiqueta ?? "").split(/[;,|]/).map((tag) => normalizeText(tag));

export const isNr1JourneyTag = (row: Pick<DashboardRow, "etiqueta">) =>
  normalizedTags(row).some((tag) => tag === "nr1" || tag.startsWith("nr1 "));

export function normalizeCompanyDisplayName(value: string) {
  return value.replace(/\s+\(([^()]+)\)\s+\(\1\)\s*$/i, " ($1)").trim();
}
