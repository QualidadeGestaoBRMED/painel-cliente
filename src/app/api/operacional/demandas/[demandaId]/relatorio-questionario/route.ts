import { NextResponse } from "next/server";

import { withOperatorRoute } from "@/src/lib/api-route";
import { jornadaForward } from "@/src/lib/jornada-api";
import { parseJornadaId } from "@/src/lib/operacional-route";

const LIMITE = 20 * 1024 * 1024;

// A psicologia anexa o relatório do questionário; com ele (e o da visita) a ST elabora a AEP.
export const POST = withOperatorRoute<{ demandaId: string }>(async (req, { email }, params) => {
  const id = parseJornadaId(params.demandaId);
  if (!id) return NextResponse.json({ error: "Demanda inválida." }, { status: 400 });
  const form = await req.formData().catch(() => null);
  const arquivo = form?.get("arquivo");
  if (!(arquivo instanceof File) || arquivo.size === 0) return NextResponse.json({ error: "Anexe o relatório." }, { status: 400 });
  if (arquivo.size > LIMITE) return NextResponse.json({ error: "O arquivo passa de 20 MB." }, { status: 400 });
  const body = new FormData();
  body.set("arquivo", arquivo, arquivo.name);
  return jornadaForward(`/staff/demands/${id}/questionnaire-report`, { method: "POST", body, email });
});
