import { NextResponse } from "next/server";

import { comPermissao } from "@/src/modulos/acesso/rotas";
import { grupoIdValido } from "@/src/modulos/admin/servidor";
import { verificacaoDoGrupo } from "@/src/modulos/auditoria/servidor";
import { gruposDoBrNet } from "@/src/modulos/painel/servidor";

// Lista de verificação de um grupo do BR NET antes de liberá-lo: as pendências que o cliente veria.
export const GET = comPermissao("gerir_grupos_e_acessos", async (req) => {
  const grupoId = new URL(req.url).searchParams.get("grupoId")?.trim();
  if (!grupoIdValido(grupoId)) return NextResponse.json({ error: "grupo_id inválido." }, { status: 400 });
  if (!(await gruposDoBrNet()).some((item) => item.grupoId === grupoId)) {
    return NextResponse.json({ error: "Nenhuma demanda NR-01 no Pipefy é deste grupo." }, { status: 404 });
  }
  return NextResponse.json(await verificacaoDoGrupo(grupoId));
});
