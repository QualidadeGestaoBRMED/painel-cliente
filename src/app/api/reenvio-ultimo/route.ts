import { NextResponse } from "next/server";

import { listParticipantes } from "@/src/core/repositories/participante-remote.repository";
import { ultimoEnvio } from "@/src/core/services/participante-form.service";
import { withAuthenticatedRoute } from "@/src/lib/api-route";
import { parseAvaliacaoId } from "@/src/lib/participantes-route";

// Último envio (ou reenvio) do questionário aos colaboradores, para a linha do tempo do cliente:
// a notificação mais recente na lista de participantes do COPSOQ (`GET /participante/{id}`).
export const GET = withAuthenticatedRoute(async (req) => {
  const avaliacaoId = parseAvaliacaoId(new URL(req.url).searchParams.get("cardId"));
  if (!avaliacaoId) return NextResponse.json({ error: "Informe um card id numérico." }, { status: 400 });
  try {
    return NextResponse.json({ ultimoEnvioEm: ultimoEnvio(await listParticipantes(String(avaliacaoId))) });
  } catch {
    return NextResponse.json({ ultimoEnvioEm: null });
  }
});
