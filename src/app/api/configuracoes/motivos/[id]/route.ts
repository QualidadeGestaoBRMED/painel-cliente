import { NextResponse } from "next/server";

import { withSuperadminRoute } from "@/src/lib/api-route";
import { jornadaForward } from "@/src/lib/jornada-api";
import { parseJornadaId } from "@/src/lib/operacional-route";
import { readJsonBody } from "@/src/lib/participantes-route";

// Renomeia, reordena ou ativa/desativa um motivo (nunca apaga: o histórico continua legível).
export const PATCH = withSuperadminRoute<{ id: string }>(async (req, { email }, params) => {
  const id = parseJornadaId(params.id);
  if (!id) return NextResponse.json({ error: "Motivo inválido." }, { status: 400 });
  const corpo = await readJsonBody<{ rotulo?: unknown; posicao?: unknown; ativo?: unknown }>(req);
  if (!corpo) return NextResponse.json({ error: "Nada para mudar." }, { status: 400 });
  return jornadaForward(`/admin/reasons/${id}`, {
    method: "PATCH",
    body: JSON.stringify({
      label: typeof corpo.rotulo === "string" ? corpo.rotulo : undefined,
      position: typeof corpo.posicao === "number" ? corpo.posicao : undefined,
      active: typeof corpo.ativo === "boolean" ? corpo.ativo : undefined,
    }),
    email,
  });
});
