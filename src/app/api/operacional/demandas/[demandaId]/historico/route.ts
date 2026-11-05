import { NextResponse } from "next/server";

import { withOperatorRoute } from "@/src/lib/api-route";
import { jornadaForward } from "@/src/lib/jornada-api";
import { parseJornadaId } from "@/src/lib/operacional-route";

// Histórico da demanda: datas sugeridas, vencidas sem resposta, escolhidas, visita realizada...
export const GET = withOperatorRoute<{ demandaId: string }>(async (_req, { email }, params) => {
  const id = parseJornadaId(params.demandaId);
  if (!id) return NextResponse.json({ error: "Demanda inválida." }, { status: 400 });
  return jornadaForward(`/staff/demands/${id}/history`, { email });
});
