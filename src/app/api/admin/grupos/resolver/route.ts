import { NextResponse } from "next/server";

import { grupoIdValido, resolverGrupo } from "@/src/lib/admin";
import { withAdminRoute } from "@/src/lib/api-route";
import { CopsoqApiError } from "@/src/lib/copsoq-api";

// Sugere o grupo do snapshot para um grupo_id do BR NET, pelo COPSOQ.
export const GET = withAdminRoute(async (req) => {
  const grupoId = new URL(req.url).searchParams.get("grupoId")?.trim();
  if (!grupoIdValido(grupoId)) return NextResponse.json({ error: "Informe o grupo_id numérico do BR NET." }, { status: 400 });
  try {
    return NextResponse.json(await resolverGrupo(grupoId));
  } catch (error) {
    if (error instanceof CopsoqApiError) return NextResponse.json({ nomeCopsoq: null, grupoSnapshot: null, candidatos: [] });
    throw error;
  }
});
