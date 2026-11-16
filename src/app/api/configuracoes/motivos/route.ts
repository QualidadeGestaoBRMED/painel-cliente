import { NextResponse } from "next/server";

import { withSuperadminRoute } from "@/src/lib/api-route";
import { jornadaForward } from "@/src/lib/jornada-api";
import { readJsonBody } from "@/src/lib/participantes-route";

const TIPOS = ["visit_cancel", "demand_archive", "request_reject"];

// Motivos de todos os formulários (ou de um, com `?tipo=`), ativos e desativados.
export const GET = withSuperadminRoute(async (req, { email }) => {
  const tipo = new URL(req.url).searchParams.get("tipo");
  if (tipo && !TIPOS.includes(tipo)) return NextResponse.json({ error: "Tipo inválido." }, { status: 400 });
  return jornadaForward(`/admin/reasons${tipo ? `?kind=${tipo}` : ""}`, { email });
});

export const POST = withSuperadminRoute(async (req, { email }) => {
  const corpo = await readJsonBody<{ tipo?: unknown; rotulo?: unknown }>(req);
  if (!corpo || typeof corpo.tipo !== "string" || !TIPOS.includes(corpo.tipo) || typeof corpo.rotulo !== "string") {
    return NextResponse.json({ error: "Informe o formulário e o motivo." }, { status: 400 });
  }
  return jornadaForward("/admin/reasons", {
    method: "POST",
    body: JSON.stringify({ kind: corpo.tipo, label: corpo.rotulo }),
    email,
  });
});
