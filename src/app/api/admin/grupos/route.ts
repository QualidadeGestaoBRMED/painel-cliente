import { NextResponse } from "next/server";

import { comPermissao } from "@/src/modulos/acesso/rotas";
import { removerGrupo, salvarGrupo } from "@/src/modulos/acesso/repositorio";
import { grupoIdValido } from "@/src/modulos/admin/servidor";
import { gruposDoBrNet } from "@/src/modulos/painel/servidor";

// Libera um grupo do BR NET no painel. Só vale grupo com jornada NR-01 no Pipefy; o nome vem do BR NET.
export const POST = comPermissao("gerir_grupos_e_acessos", async (req, { email }) => {
  const corpo = (await req.json().catch(() => null)) as { grupoId?: unknown } | null;
  if (!grupoIdValido(corpo?.grupoId)) return NextResponse.json({ error: "Informe o grupo_id numérico do BR NET." }, { status: 400 });
  const grupo = (await gruposDoBrNet()).find((item) => item.grupoId === corpo.grupoId);
  if (!grupo) return NextResponse.json({ error: "Nenhuma demanda NR-01 no Pipefy é deste grupo." }, { status: 422 });
  await salvarGrupo(grupo.grupoId, grupo.grupoNome, email);
  return new Response(null, { status: 204 });
});

// Tira o grupo do painel e apaga os acessos dele.
export const DELETE = comPermissao("gerir_grupos_e_acessos", async (req) => {
  const grupoId = new URL(req.url).searchParams.get("grupoId")?.trim();
  if (!grupoIdValido(grupoId)) return NextResponse.json({ error: "grupo_id inválido." }, { status: 400 });
  await removerGrupo(grupoId);
  return new Response(null, { status: 204 });
});
