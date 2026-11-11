import { NextResponse } from "next/server";

import { withOperatorRoute } from "@/src/lib/api-route";
import { jornadaForward } from "@/src/lib/jornada-api";
import { parseJornadaId } from "@/src/lib/operacional-route";
import { readJsonBody } from "@/src/lib/participantes-route";

const STATUS = ["em_andamento", "em_avaliacao", "finalizado", "arquivado"];

// Encerra a coleta (para análise, finalizada ou arquivada) ou reabre (o cliente pediu mais prazo).
// A Jornada leva o status ao COPSOQ, onde só `em_andamento` aceita respostas e reenvios.
export const POST = withOperatorRoute<{ demandaId: string }>(async (req, { email }, params) => {
  const id = parseJornadaId(params.demandaId);
  if (!id) return NextResponse.json({ error: "Demanda inválida." }, { status: 400 });
  const status = (await readJsonBody<{ status?: unknown }>(req))?.status;
  if (typeof status !== "string" || !STATUS.includes(status)) {
    return NextResponse.json({ error: "Status inválido." }, { status: 400 });
  }
  return jornadaForward(`/staff/demands/${id}/campaign/status`, { method: "POST", body: JSON.stringify({ status }), email });
});
