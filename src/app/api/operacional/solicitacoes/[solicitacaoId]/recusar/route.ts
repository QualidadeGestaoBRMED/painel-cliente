import { NextResponse } from "next/server";

import { withOperatorRoute } from "@/src/lib/api-route";
import { jornadaForward } from "@/src/lib/jornada-api";
import { parseSolicitacaoId } from "@/src/lib/operacional-route";
import { readJsonBody } from "@/src/lib/participantes-route";

// O motivo aparece para o cliente na home dele, junto da solicitação recusada.
export const POST = withOperatorRoute<{ solicitacaoId: string }>(async (req, { email }, params) => {
  const id = parseSolicitacaoId(params.solicitacaoId);
  if (!id) return NextResponse.json({ error: "Solicitação inválida." }, { status: 400 });
  const motivo = String((await readJsonBody<{ motivo?: string }>(req))?.motivo ?? "").trim();
  if (motivo.length < 3 || motivo.length > 1000) {
    return NextResponse.json({ error: "Escreva o motivo para o cliente (3 a 1000 caracteres)." }, { status: 400 });
  }
  return jornadaForward(`/staff/requests/${id}/reject`, {
    method: "POST",
    body: JSON.stringify({ reason: motivo }),
    email,
  });
});
