import { NextResponse } from "next/server";

import { listarAcessos, listarGrupos } from "@/src/data/acessos.data";
import { gruposNr1DoSnapshot } from "@/src/lib/admin";
import { withAdminRoute } from "@/src/lib/api-route";

// Tudo que a aba Admin mostra: grupos ligados, acessos por e-mail e os grupos do snapshot.
export const GET = withAdminRoute(async () => {
  const [grupos, acessos, gruposSnapshot] = await Promise.all([listarGrupos(), listarAcessos(), gruposNr1DoSnapshot()]);
  return NextResponse.json({ grupos, acessos, gruposSnapshot });
});
