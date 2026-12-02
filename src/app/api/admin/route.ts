import { NextResponse } from "next/server";

import { listarAcessos, listarGrupos } from "@/src/modulos/acesso/repositorio";
import { gruposNr1DoSnapshot } from "@/src/modulos/admin/servidor";
import { comPermissao } from "@/src/modulos/acesso/rotas";

// Tudo que a aba Admin mostra: grupos ligados, acessos por e-mail e os grupos do snapshot.
export const GET = comPermissao("gerir_grupos_e_acessos", async () => {
  const [grupos, acessos, gruposSnapshot] = await Promise.all([listarGrupos(), listarAcessos(), gruposNr1DoSnapshot()]);
  return NextResponse.json({ grupos, acessos, gruposSnapshot });
});
