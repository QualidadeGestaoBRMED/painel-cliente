import { NextResponse } from "next/server";

import { withSuperadminRoute } from "@/src/lib/api-route";
import { jornadaForward } from "@/src/lib/jornada-api";
import { readJsonBody } from "@/src/lib/participantes-route";

// Cadastra ou altera uma pessoa do operacional; `ativo: false` tira o acesso.
export const PUT = withSuperadminRoute<{ email: string }>(async (req, { email }, params) => {
  const corpo = await readJsonBody<{ nome?: unknown; permissoes?: unknown; ativo?: unknown }>(req);
  if (!corpo || typeof corpo.nome !== "string" || !Array.isArray(corpo.permissoes)) {
    return NextResponse.json({ error: "Informe o nome e as permissões." }, { status: 400 });
  }
  const pessoa = decodeURIComponent(params.email).trim().toLowerCase();
  return jornadaForward(`/admin/staff/${encodeURIComponent(pessoa)}`, {
    method: "PUT",
    body: JSON.stringify({ name: corpo.nome, permissions: corpo.permissoes, active: corpo.ativo !== false }),
    email,
  });
});
