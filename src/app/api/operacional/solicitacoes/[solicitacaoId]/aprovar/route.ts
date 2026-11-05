import { NextResponse } from "next/server";

import { withOperatorRoute } from "@/src/lib/api-route";
import { jornadaForward } from "@/src/lib/jornada-api";
import { parseJornadaId } from "@/src/lib/operacional-route";
import { readJsonBody } from "@/src/lib/participantes-route";

type Corpo = { inicio?: string; disparo?: string | null };

// Aprovar cria a demanda e a campanha `agendada` no COPSOQ, no formulário padrão da Jornada
// (`DEFAULT_FORM_ID`). O suporte define quando a demanda começa e quando o questionário sai;
// a visita é decisão da segurança, depois, no painel.
export const POST = withOperatorRoute<{ solicitacaoId: string }>(async (req, { email }, params) => {
  const id = parseJornadaId(params.solicitacaoId);
  if (!id) return NextResponse.json({ error: "Solicitação inválida." }, { status: 400 });
  const corpo = await readJsonBody<Corpo>(req);
  const inicio = String(corpo?.inicio ?? "").trim();
  const disparo = String(corpo?.disparo ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(inicio)) {
    return NextResponse.json({ error: "Informe o início da demanda." }, { status: 400 });
  }
  // Data e hora do `datetime-local`, sem fuso: a Jornada lê como horário de São Paulo.
  if (disparo && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(disparo)) {
    return NextResponse.json({ error: "Data e hora de disparo inválidas." }, { status: 400 });
  }
  return jornadaForward(`/staff/requests/${id}/accept`, {
    method: "POST",
    body: JSON.stringify({ start_for: inicio, dispatch_at: disparo || null }),
    email,
  });
});
