import { NextResponse } from "next/server";

import { withAuthenticatedRoute } from "@/src/lib/api-route";
import { jornadaForward } from "@/src/lib/jornada-api";
import { parseAvaliacaoId } from "@/src/lib/participantes-route";

// Quórum de uma pesquisa (com os GHEs), lido ao vivo do COPSOQ pela Jornada. A home traz só uma cópia.
export const GET = withAuthenticatedRoute(async (req) => {
  const avaliacaoId = parseAvaliacaoId(new URL(req.url).searchParams.get("cardId"));
  if (!avaliacaoId) return NextResponse.json({ error: "Informe um card id numérico." }, { status: 400 });
  return jornadaForward(`/campaigns/${avaliacaoId}/quorum`);
});
