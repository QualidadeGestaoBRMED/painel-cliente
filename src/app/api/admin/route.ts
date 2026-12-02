import { NextResponse } from "next/server";

import { PAGINAS_DO_ADMIN } from "@/src/modulos/acesso/perfis";
import { comPermissao } from "@/src/modulos/acesso/rotas";
import { listarAcessos, listarGrupos } from "@/src/modulos/acesso/repositorio";
import { gruposDoBrNet } from "@/src/modulos/painel/servidor";

// Tudo que a tela de grupos e acessos mostra: grupos liberados, acessos por e-mail e os grupos do BR NET
// com jornada NR-01 no Pipefy (os que podem ser liberados), e os escopos de quem pede, para a tela
// mostrar só as ações que ele pode fazer.
export const GET = comPermissao(PAGINAS_DO_ADMIN.grupos, async (_req, { quem }) => {
  const [grupos, acessos, disponiveis] = await Promise.all([listarGrupos(), listarAcessos(), gruposDoBrNet()]);
  return NextResponse.json({ grupos, acessos, disponiveis, permissoes: quem.permissoes });
});
