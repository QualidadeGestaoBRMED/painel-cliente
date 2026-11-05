import { NextResponse } from "next/server";

import { withOperatorRoute } from "@/src/lib/api-route";
import { jornadaForward } from "@/src/lib/jornada-api";
import { parseJornadaId } from "@/src/lib/operacional-route";

// A segurança decide que a demanda não terá visita: ela sai da Triagem ST.
export const POST = withOperatorRoute<{ demandaId: string }>(async (_req, { email }, params) => {
  const id = parseJornadaId(params.demandaId);
  if (!id) return NextResponse.json({ error: "Demanda inválida." }, { status: 400 });
  return jornadaForward(`/staff/demands/${id}/visits/none`, { method: "POST", email });
});
