import { NextResponse } from "next/server";

import { withOperatorRoute } from "@/src/lib/api-route";
import { jornadaForward } from "@/src/lib/jornada-api";
import { parseJornadaId } from "@/src/lib/operacional-route";
import { readJsonBody } from "@/src/lib/participantes-route";

// Cancela a visita em aberto (adicionada por engano, ou que não vai mais acontecer), com o motivo.
export const POST = withOperatorRoute<{ demandaId: string }>(async (req, { email }, params) => {
  const id = parseJornadaId(params.demandaId);
  if (!id) return NextResponse.json({ error: "Demanda inválida." }, { status: 400 });
  const motivo = (await readJsonBody<{ motivo?: unknown }>(req))?.motivo;
  if (typeof motivo !== "string" || motivo.trim().length < 3 || motivo.length > 500) {
    return NextResponse.json({ error: "Informe o motivo (de 3 a 500 caracteres)." }, { status: 400 });
  }
  return jornadaForward(`/staff/demands/${id}/visits/cancel`, {
    method: "POST",
    body: JSON.stringify({ reason: motivo.trim() }),
    email,
  });
});
