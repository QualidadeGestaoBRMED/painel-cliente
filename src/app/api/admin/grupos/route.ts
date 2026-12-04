import { NextResponse } from "next/server";

import { registrarEvento } from "@/src/infra/trilha";
import { comPermissao } from "@/src/modulos/acesso/rotas";
import { removerGrupo, salvarGrupo } from "@/src/modulos/acesso/repositorio";
import { grupoIdValido } from "@/src/modulos/admin/servidor";
import { pendenciasNaoVerificadas } from "@/src/modulos/auditoria/dominio";
import { verificacaoDoGrupo } from "@/src/modulos/auditoria/servidor";
import { gruposDoBrNet } from "@/src/modulos/painel/servidor";

// Libera um grupo do BR NET no painel. Só vale grupo com jornada NR-01 no Pipefy; o nome vem do BR NET.
// Cada pendência atual do grupo tem de vir em `verificados` (lista de verificação da tela): pendência
// nova, surgida depois que a lista foi aberta, barra a liberação.
export const POST = comPermissao("release_groups", async (req, { email, req: ctx }) => {
  const corpo = (await req.json().catch(() => null)) as { grupoId?: unknown; verificados?: unknown } | null;
  if (!grupoIdValido(corpo?.grupoId)) return NextResponse.json({ error: "Informe o grupo_id numérico do BR NET." }, { status: 400 });
  const grupo = (await gruposDoBrNet()).find((item) => item.grupoId === corpo.grupoId);
  if (!grupo) return NextResponse.json({ error: "Nenhuma demanda NR-01 no Pipefy é deste grupo." }, { status: 422 });
  const verificados = Array.isArray(corpo?.verificados) ? corpo.verificados.filter((id): id is string => typeof id === "string") : [];
  const faltam = pendenciasNaoVerificadas((await verificacaoDoGrupo(grupo.grupoId)).achados, verificados);
  if (faltam.length > 0) {
    return NextResponse.json(
      { error: `Há ${faltam.length} pendência(s) do grupo sem verificação. Revise a lista antes de liberar.`, faltam: faltam.map((item) => item.id) },
      { status: 409 },
    );
  }
  await salvarGrupo(grupo.grupoId, grupo.grupoNome, email);
  await registrarEvento({ acao: "admin.grupo_liberado", email, alvo: grupo.grupoId, detalhes: { grupoNome: grupo.grupoNome } }, ctx);
  return new Response(null, { status: 204 });
});

// Tira o grupo do painel e apaga os acessos dele.
export const DELETE = comPermissao("delete_groups", async (req, { email, req: ctx }) => {
  const grupoId = new URL(req.url).searchParams.get("grupoId")?.trim();
  if (!grupoIdValido(grupoId)) return NextResponse.json({ error: "grupo_id inválido." }, { status: 400 });
  await removerGrupo(grupoId);
  await registrarEvento({ acao: "admin.grupo_excluido", email, alvo: grupoId }, ctx);
  return new Response(null, { status: 204 });
});
