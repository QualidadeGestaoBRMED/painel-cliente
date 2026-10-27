import { NextResponse } from "next/server";

import { withAuthenticatedRoute } from "@/src/lib/api-route";
import { getGroupDashboard, JornadaApiError } from "@/src/lib/jornada-api";

// Painel do cliente, repassado da Jornada. O navegador chama esta rota; a chave da Jornada fica
// no servidor.
//
// Por enquanto o grupo vem da query (`?grupo=`) e a rota exige a sessão interna (Google da
// BR MED). Com o login do BR NET, o grupo passa a sair da sessão e a query deixa de dar acesso.
export const GET = withAuthenticatedRoute(async (req) => {
  const grupo = new URL(req.url).searchParams.get("grupo")?.trim();
  if (!grupo) return NextResponse.json({ painel: null });

  try {
    return NextResponse.json({ painel: await getGroupDashboard(grupo) });
  } catch (error) {
    const status = error instanceof JornadaApiError && error.status === 500 ? 500 : 502;
    const message = error instanceof Error ? error.message : "Falha ao montar o painel do cliente.";
    return NextResponse.json({ error: message }, { status });
  }
});
