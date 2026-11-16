import { NextResponse } from "next/server";

import { withSuperadminRoute } from "@/src/lib/api-route";
import { jornadaForward } from "@/src/lib/jornada-api";
import { readJsonBody } from "@/src/lib/participantes-route";

// Muda um parâmetro; a Jornada recusa (409) valor fora dos limites.
export const PUT = withSuperadminRoute<{ chave: string }>(async (req, { email }, params) => {
  if (!/^[a-z_]{3,60}$/.test(params.chave)) return NextResponse.json({ error: "Parâmetro inválido." }, { status: 400 });
  const corpo = await readJsonBody<{ valor?: unknown }>(req);
  if (!corpo || !("valor" in corpo)) return NextResponse.json({ error: "Informe o valor." }, { status: 400 });
  return jornadaForward(`/admin/parameters/${params.chave}`, {
    method: "PUT",
    body: JSON.stringify({ value: corpo.valor }),
    email,
  });
});
