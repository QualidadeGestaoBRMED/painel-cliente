import { NextResponse } from "next/server";

import { withOperatorRoute } from "@/src/lib/api-route";
import { jornadaForward } from "@/src/lib/jornada-api";
import { parseJornadaId } from "@/src/lib/operacional-route";
import { readJsonBody } from "@/src/lib/participantes-route";

const DATA_HORA = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

// A segurança adiciona uma visita (a primeira ou outra) já com as datas para o cliente escolher.
// A Jornada recusa (409) enquanto a anterior estiver em aberto. Sem fuso = horário de São Paulo.
export const POST = withOperatorRoute<{ demandaId: string }>(async (req, { email }, params) => {
  const id = parseJornadaId(params.demandaId);
  if (!id) return NextResponse.json({ error: "Demanda inválida." }, { status: 400 });
  const datas = (await readJsonBody<{ datas?: unknown }>(req))?.datas;
  if (!Array.isArray(datas) || datas.length < 1 || datas.length > 5 || !datas.every((item) => typeof item === "string" && DATA_HORA.test(item))) {
    return NextResponse.json({ error: "Informe de 1 a 5 datas com hora." }, { status: 400 });
  }
  return jornadaForward(`/staff/demands/${id}/visits`, {
    method: "POST",
    body: JSON.stringify({ options: datas.map((inicio) => ({ starts_at: inicio })) }),
    email,
  });
});
