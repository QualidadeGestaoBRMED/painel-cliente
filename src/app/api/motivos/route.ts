import { NextResponse } from "next/server";

import { withOperatorRoute } from "@/src/lib/api-route";
import { jornadaForward } from "@/src/lib/jornada-api";

const TIPOS = ["visit_cancel", "demand_archive", "request_reject"];

// Motivos ativos de um formulário do operacional (cancelar visita, arquivar, recusar), em ordem.
export const GET = withOperatorRoute(async (req, { email }) => {
  const tipo = new URL(req.url).searchParams.get("tipo");
  if (!tipo || !TIPOS.includes(tipo)) return NextResponse.json({ error: "Tipo inválido." }, { status: 400 });
  return jornadaForward(`/staff/reasons?kind=${tipo}`, { email });
});
