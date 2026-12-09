import { NextResponse } from "next/server";

import { PAGINAS_DO_ADMIN } from "@/src/modulos/acesso/perfis";
import { comPermissao } from "@/src/modulos/acesso/rotas";
import { grupoIdValido } from "@/src/modulos/admin/servidor";
import { verificacaoDoGrupo } from "@/src/modulos/auditoria/servidor";
import { gruposDoBrNet } from "@/src/modulos/painel/servidor";

// Pendências de um grupo do BR NET (as mesmas regras da auditoria): a lista de verificação antes de
// liberá-lo e a aba Pendências na página do grupo. Só leitura: vale para quem abre a tela de grupos,
// mesmo sem a auditoria geral (que é só do super admin).
export const GET = comPermissao(PAGINAS_DO_ADMIN.grupos, async (req) => {
  const grupoId = new URL(req.url).searchParams.get("grupoId")?.trim();
  if (!grupoIdValido(grupoId)) return NextResponse.json({ error: "grupo_id inválido." }, { status: 400 });
  if (!(await gruposDoBrNet()).some((item) => item.grupoId === grupoId)) {
    return NextResponse.json({ error: "Nenhuma demanda NR-01 no Pipefy é deste grupo." }, { status: 404 });
  }
  return NextResponse.json(await verificacaoDoGrupo(grupoId));
});
