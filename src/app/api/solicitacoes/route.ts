import { NextResponse } from "next/server";

import { withAuthenticatedRoute } from "@/src/lib/api-route";
import { jornadaForward } from "@/src/lib/jornada-api";
import { rateLimited } from "@/src/lib/participantes-route";

// Envia a solicitação. A Jornada valida a planilha de novo, grava o pedido e avisa o suporte, que
// aprova (e decide visita e data do questionário) ou recusa;
// planilha bloqueada volta 422 com o relatório do COPSOQ.
export const POST = withAuthenticatedRoute(async (req, { email }) => {
  const limited = rateLimited("solicitar", email, 5);
  if (limited) return limited;
  const form = await req.formData().catch(() => null);
  const grupo = String(form?.get("grupo") ?? "").trim();
  const unidade = String(form?.get("unidade") ?? "").trim();
  const inicio = String(form?.get("inicio") ?? "").trim();
  const disparo = String(form?.get("disparo") ?? "").trim();
  const planilha = form?.get("planilha");
  if (!grupo || !unidade || !(planilha instanceof File)) {
    return NextResponse.json({ error: "Escolha a unidade e anexe a planilha." }, { status: 400 });
  }
  // Data e hora do `datetime-local`, sem fuso: a Jornada lê como horário de São Paulo.
  if (disparo && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(disparo)) {
    return NextResponse.json({ error: "Data e hora do questionário inválidas." }, { status: 400 });
  }

  const body = new FormData();
  body.set("brnet_group_id", grupo);
  body.set("unit_id", unidade);
  if (inicio) body.set("start_suggested_for", inicio);
  if (disparo) body.set("dispatch_suggested_at", disparo);
  body.set("planilha", planilha, planilha.name);
  return jornadaForward("/requests", { method: "POST", body, email });
});
