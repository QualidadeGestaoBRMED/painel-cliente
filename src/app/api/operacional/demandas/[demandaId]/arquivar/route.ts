import { NextResponse } from "next/server";

import { withOperatorRoute } from "@/src/lib/api-route";
import { jornadaForward } from "@/src/lib/jornada-api";
import { parseJornadaId } from "@/src/lib/operacional-route";
import { readJsonBody } from "@/src/lib/participantes-route";

// Arquiva a demanda com um motivo interno: ela sai da home do cliente e da matriz.
export const POST = withOperatorRoute<{ demandaId: string }>(async (req, { email }, params) => {
  const id = parseJornadaId(params.demandaId);
  if (!id) return NextResponse.json({ error: "Demanda inválida." }, { status: 400 });
  const motivo = String((await readJsonBody<{ motivo?: string }>(req))?.motivo ?? "").trim();
  if (motivo.length < 3) return NextResponse.json({ error: "Informe o motivo." }, { status: 400 });
  return jornadaForward(`/staff/demands/${id}/archive`, { method: "POST", body: JSON.stringify({ reason: motivo }), email });
});
