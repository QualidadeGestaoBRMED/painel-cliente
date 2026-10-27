import { NextResponse } from "next/server";

import { withAuthenticatedRoute } from "@/src/lib/api-route";
import { jornadaForward } from "@/src/lib/jornada-api";

// Unidades do grupo para abrir uma solicitação. Até o login do BR NET o grupo vem da query.
export const GET = withAuthenticatedRoute(async (req) => {
  const grupo = new URL(req.url).searchParams.get("grupo")?.trim();
  if (!grupo) return NextResponse.json([]);
  return jornadaForward(`/groups/${encodeURIComponent(grupo)}/units`);
});
