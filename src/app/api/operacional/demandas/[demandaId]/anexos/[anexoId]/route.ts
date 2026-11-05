import { NextResponse } from "next/server";

import { withOperatorRoute } from "@/src/lib/api-route";
import { jornadaDownload, jornadaForward } from "@/src/lib/jornada-api";
import { parseJornadaId } from "@/src/lib/operacional-route";

type Params = { demandaId: string; anexoId: string };

// Baixa um arquivo da demanda (relatório ou anexo).
export const GET = withOperatorRoute<Params>(async (_req, { email }, params) => {
  const id = parseJornadaId(params.demandaId);
  const anexo = parseJornadaId(params.anexoId);
  if (!id || !anexo) return NextResponse.json({ error: "Arquivo inválido." }, { status: 400 });
  return jornadaDownload(`/staff/demands/${id}/documents/${anexo}`, email);
});

// Remove um anexo livre (relatório não sai: anexe um novo).
export const DELETE = withOperatorRoute<Params>(async (_req, { email }, params) => {
  const id = parseJornadaId(params.demandaId);
  const anexo = parseJornadaId(params.anexoId);
  if (!id || !anexo) return NextResponse.json({ error: "Arquivo inválido." }, { status: 400 });
  return jornadaForward(`/staff/demands/${id}/documents/${anexo}`, { method: "DELETE", email });
});
