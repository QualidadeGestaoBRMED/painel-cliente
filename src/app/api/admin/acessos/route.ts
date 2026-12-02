import { NextResponse } from "next/server";

import { comPermissao } from "@/src/modulos/acesso/rotas";
import { listarGrupos, removerAcesso, salvarAcesso } from "@/src/modulos/acesso/repositorio";
import { emailValido } from "@/src/modulos/admin/servidor";
import { painelDoGrupo } from "@/src/modulos/painel/servidor";

// Dá (ou troca) o acesso de um e-mail a um grupo. `empresas` (empresa_id do BR NET) vazio: o grupo inteiro.
export const POST = comPermissao("gerir_grupos_e_acessos", async (req, { email: autor }) => {
  const corpo = (await req.json().catch(() => null)) as { email?: unknown; grupoId?: unknown; empresas?: unknown } | null;
  const email = typeof corpo?.email === "string" ? corpo.email.trim().toLowerCase() : "";
  if (!emailValido(email)) return NextResponse.json({ error: "E-mail inválido." }, { status: 400 });
  const grupo = (await listarGrupos()).find((item) => item.grupoId === corpo?.grupoId);
  if (!grupo) return NextResponse.json({ error: "Cadastre o grupo antes de dar acesso a ele." }, { status: 422 });

  const pedidas = Array.isArray(corpo?.empresas) ? corpo.empresas.filter((id): id is string => typeof id === "string") : [];
  const doGrupo = new Set((await painelDoGrupo(grupo.grupoId)).unidades.flatMap((unidade) => (unidade.empresaId ? [unidade.empresaId] : [])));
  if (pedidas.some((id) => !doGrupo.has(id))) {
    return NextResponse.json({ error: "Há empresas que não são deste grupo." }, { status: 422 });
  }
  await salvarAcesso(email, grupo.grupoId, [...new Set(pedidas)], autor);
  return new Response(null, { status: 204 });
});

export const DELETE = comPermissao("gerir_grupos_e_acessos", async (req) => {
  const params = new URL(req.url).searchParams;
  const email = params.get("email")?.trim().toLowerCase();
  const grupoId = params.get("grupoId")?.trim();
  if (!email || !grupoId) return NextResponse.json({ error: "Informe e-mail e grupo." }, { status: 400 });
  await removerAcesso(email, grupoId);
  return new Response(null, { status: 204 });
});
