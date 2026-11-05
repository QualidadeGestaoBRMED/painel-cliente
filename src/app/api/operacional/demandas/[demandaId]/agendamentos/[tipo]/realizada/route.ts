import { NextResponse } from "next/server";

import { withOperatorRoute } from "@/src/lib/api-route";
import { jornadaForward } from "@/src/lib/jornada-api";
import { parseAgendamento, parseJornadaId } from "@/src/lib/operacional-route";

// A visita ou a apresentação marcada aconteceu. Só vale para a que está em aberto com data confirmada.
export const POST = withOperatorRoute<{ demandaId: string; tipo: string }>(async (_req, { email }, params) => {
  const id = parseJornadaId(params.demandaId);
  const tipo = parseAgendamento(params.tipo);
  if (!id || !tipo) return NextResponse.json({ error: "Demanda inválida." }, { status: 400 });
  return jornadaForward(`/staff/demands/${id}/schedules/${tipo}/done`, { method: "POST", email });
});
