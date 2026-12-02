import { NextResponse } from "next/server";

import { comPermissao } from "@/src/modulos/acesso/rotas";
import { listarAcessos, listarGrupos } from "@/src/modulos/acesso/repositorio";
import { gruposDoBrNet } from "@/src/modulos/painel/servidor";

// Tudo que a tela de grupos e acessos mostra: grupos liberados, acessos por e-mail e os grupos do BR NET
// com jornada NR-01 no Pipefy (os que podem ser liberados).
export const GET = comPermissao("gerir_grupos_e_acessos", async () => {
  const [grupos, acessos, disponiveis] = await Promise.all([listarGrupos(), listarAcessos(), gruposDoBrNet()]);
  return NextResponse.json({ grupos, acessos, disponiveis });
});
