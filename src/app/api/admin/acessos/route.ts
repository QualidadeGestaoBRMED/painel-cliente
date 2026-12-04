import { NextResponse } from "next/server";

import { registrarEvento } from "@/src/infra/trilha";
import { PERFIS_DO_CLIENTE } from "@/src/modulos/acesso/perfis";
import { comPermissao } from "@/src/modulos/acesso/rotas";
import { listarGrupos, removerAcesso, salvarAcesso } from "@/src/modulos/acesso/repositorio";
import { emailValido } from "@/src/modulos/admin/servidor";
import { painelDoGrupo } from "@/src/modulos/painel/servidor";

// Dá (ou altera) o acesso de um e-mail de cliente a um grupo, com o perfil do cliente. `empresas`
// (empresa_id do BR NET) vazio: o grupo inteiro.
export const POST = comPermissao("add_clients", async (req, { email: autor, req: ctx }) => {
  const corpo = (await req.json().catch(() => null)) as { email?: unknown; grupoId?: unknown; perfil?: unknown; empresas?: unknown } | null;
  const email = typeof corpo?.email === "string" ? corpo.email.trim().toLowerCase() : "";
  if (!emailValido(email)) return NextResponse.json({ error: "E-mail inválido." }, { status: 400 });
  const perfil = PERFIS_DO_CLIENTE.find((item) => item === (corpo?.perfil ?? "client_member"));
  if (!perfil) return NextResponse.json({ error: "Perfil de cliente inválido." }, { status: 400 });
  const grupo = (await listarGrupos()).find((item) => item.grupoId === corpo?.grupoId);
  if (!grupo) return NextResponse.json({ error: "Libere o grupo antes de dar acesso a ele." }, { status: 422 });

  const pedidas = Array.isArray(corpo?.empresas) ? corpo.empresas.filter((id): id is string => typeof id === "string") : [];
  const doGrupo = new Set((await painelDoGrupo(grupo.grupoId)).unidades.flatMap((unidade) => (unidade.empresaId ? [unidade.empresaId] : [])));
  if (pedidas.some((id) => !doGrupo.has(id))) {
    return NextResponse.json({ error: "Há empresas que não são deste grupo." }, { status: 422 });
  }
  await salvarAcesso(email, grupo.grupoId, perfil, [...new Set(pedidas)], autor);
  await registrarEvento({ acao: "admin.acesso_salvo", email: autor, alvo: email, detalhes: { grupoId: grupo.grupoId, perfil, empresas: [...new Set(pedidas)] } }, ctx);
  return new Response(null, { status: 204 });
});

export const DELETE = comPermissao("remove_clients", async (req, { email: autor, req: ctx }) => {
  const params = new URL(req.url).searchParams;
  const email = params.get("email")?.trim().toLowerCase();
  const grupoId = params.get("grupoId")?.trim();
  if (!email || !grupoId) return NextResponse.json({ error: "Informe e-mail e grupo." }, { status: 400 });
  await removerAcesso(email, grupoId);
  await registrarEvento({ acao: "admin.acesso_removido", email: autor, alvo: email, detalhes: { grupoId } }, ctx);
  return new Response(null, { status: 204 });
});
