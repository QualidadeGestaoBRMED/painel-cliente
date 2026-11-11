import { NextResponse } from "next/server";

import { withOperatorRoute } from "@/src/lib/api-route";
import { jornadaForward } from "@/src/lib/jornada-api";
import { parseJornadaId } from "@/src/lib/operacional-route";

// A ST decide que a AEP sai sem apresentação: é entregue quando ficar pronta (na hora, se já estiver).
export const POST = withOperatorRoute<{ demandaId: string }>(async (_req, { email }, params) => {
  const id = parseJornadaId(params.demandaId);
  if (!id) return NextResponse.json({ error: "Demanda inválida." }, { status: 400 });
  return jornadaForward(`/staff/demands/${id}/presentation/none`, { method: "POST", email });
});

// Volta atrás enquanto a AEP não foi entregue: haverá apresentação.
export const DELETE = withOperatorRoute<{ demandaId: string }>(async (_req, { email }, params) => {
  const id = parseJornadaId(params.demandaId);
  if (!id) return NextResponse.json({ error: "Demanda inválida." }, { status: 400 });
  return jornadaForward(`/staff/demands/${id}/presentation/none`, { method: "DELETE", email });
});
