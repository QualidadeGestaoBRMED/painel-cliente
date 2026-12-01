import { NextResponse } from "next/server";

import { removerGrupo, salvarGrupo } from "@/src/data/acessos.data";
import { grupoIdValido, gruposNr1DoSnapshot } from "@/src/lib/admin";
import { withAdminRoute } from "@/src/lib/api-route";

// Liga um grupo_id do BR NET a um grupo do snapshot (ou troca a ligação).
export const POST = withAdminRoute(async (req, { email }) => {
  const corpo = (await req.json().catch(() => null)) as { grupoId?: unknown; grupoNome?: unknown } | null;
  if (!grupoIdValido(corpo?.grupoId)) return NextResponse.json({ error: "Informe o grupo_id numérico do BR NET." }, { status: 400 });
  const grupoNome = typeof corpo.grupoNome === "string" ? corpo.grupoNome.trim() : "";
  if (!(await gruposNr1DoSnapshot()).includes(grupoNome)) {
    return NextResponse.json({ error: "Escolha um grupo que exista no snapshot." }, { status: 422 });
  }
  await salvarGrupo(corpo.grupoId, grupoNome, email);
  return new Response(null, { status: 204 });
});

// Desliga o grupo e apaga os acessos dele.
export const DELETE = withAdminRoute(async (req) => {
  const grupoId = new URL(req.url).searchParams.get("grupoId")?.trim();
  if (!grupoIdValido(grupoId)) return NextResponse.json({ error: "grupo_id inválido." }, { status: 400 });
  await removerGrupo(grupoId);
  return new Response(null, { status: 204 });
});
