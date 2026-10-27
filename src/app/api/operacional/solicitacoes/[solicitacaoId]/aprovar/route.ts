import { NextResponse } from "next/server";

import { withOperatorRoute } from "@/src/lib/api-route";
import { jornadaForward } from "@/src/lib/jornada-api";
import { parseSolicitacaoId } from "@/src/lib/operacional-route";
import { readJsonBody } from "@/src/lib/participantes-route";

type Corpo = { temVisita?: boolean; disparo?: string | null };

// Aprovar cria a demanda e a campanha `agendada` no COPSOQ, no formulário padrão da Jornada
// (`DEFAULT_FORM_ID`). Sem data de disparo, vale a sugerida
// pelo cliente; sem nenhuma e sem visita, a Jornada recusa com 409 e a tela mostra o motivo.
export const POST = withOperatorRoute<{ solicitacaoId: string }>(async (req, { email }, params) => {
  const id = parseSolicitacaoId(params.solicitacaoId);
  if (!id) return NextResponse.json({ error: "Solicitação inválida." }, { status: 400 });
  const corpo = await readJsonBody<Corpo>(req);
  const disparo = String(corpo?.disparo ?? "").trim();
  if (typeof corpo?.temVisita !== "boolean") {
    return NextResponse.json({ error: "Informe se há visita técnica." }, { status: 400 });
  }
  // Data e hora do `datetime-local`, sem fuso: a Jornada lê como horário de São Paulo.
  if (disparo && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(disparo)) {
    return NextResponse.json({ error: "Data e hora de disparo inválidas." }, { status: 400 });
  }
  return jornadaForward(`/staff/requests/${id}/accept`, {
    method: "POST",
    body: JSON.stringify({ has_visit: corpo.temVisita, dispatch_at: disparo || null }),
    email,
  });
});
