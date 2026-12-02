import { NextResponse } from "next/server";

import { listarGrupos, removerAcesso, salvarAcesso } from "@/src/data/acessos.data";
import { painelDoGrupo } from "@/src/lib/acesso";
import { emailValido } from "@/src/lib/admin";
import { withAdminRoute } from "@/src/lib/api-route";

// Dá (ou troca) o acesso de um e-mail a um grupo. `unidades` vazio: o grupo inteiro.
export const POST = withAdminRoute(async (req, { email: admin }) => {
  const corpo = (await req.json().catch(() => null)) as { email?: unknown; grupoId?: unknown; unidades?: unknown } | null;
  const email = typeof corpo?.email === "string" ? corpo.email.trim().toLowerCase() : "";
  if (!emailValido(email)) return NextResponse.json({ error: "E-mail inválido." }, { status: 400 });
  const grupo = (await listarGrupos()).find((item) => item.grupoId === corpo?.grupoId);
  if (!grupo) return NextResponse.json({ error: "Cadastre o grupo antes de dar acesso a ele." }, { status: 422 });

  const pedidas = Array.isArray(corpo?.unidades) ? corpo.unidades.filter((id): id is string => typeof id === "string") : [];
  const doGrupo = new Set((await painelDoGrupo(grupo.grupoNome, grupo.grupoId)).unidades.map((unidade) => unidade.nome));
  if (pedidas.some((id) => !doGrupo.has(id))) {
    return NextResponse.json({ error: "Há unidades que não são deste grupo." }, { status: 422 });
  }
  await salvarAcesso(email, grupo.grupoId, [...new Set(pedidas)], admin);
  return new Response(null, { status: 204 });
});

export const DELETE = withAdminRoute(async (req) => {
  const params = new URL(req.url).searchParams;
  const email = params.get("email")?.trim().toLowerCase();
  const grupoId = params.get("grupoId")?.trim();
  if (!email || !grupoId) return NextResponse.json({ error: "Informe e-mail e grupo." }, { status: 400 });
  await removerAcesso(email, grupoId);
  return new Response(null, { status: 204 });
});
