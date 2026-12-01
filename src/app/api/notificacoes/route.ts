import { NextResponse } from "next/server";

import { marcarNotificacoesLidas } from "@/src/data/acessos.data";
import { escopoDe } from "@/src/lib/acesso";
import { withAuthenticatedRoute } from "@/src/lib/api-route";
import { notificacoesDoEscopo } from "@/src/lib/notificacoes";

async function escopoPedido(email: string, grupoId: string | null | undefined) {
  return (await escopoDe(email)).find((escopo) => escopo.grupoId === grupoId?.trim()) ?? null;
}

// Sino do topo: quórum atingido nas pesquisas das unidades que o e-mail vê (`?grupo=<grupo_id>`).
export const GET = withAuthenticatedRoute(async (req, { email }) => {
  const escopo = await escopoPedido(email, new URL(req.url).searchParams.get("grupo"));
  if (!escopo) return NextResponse.json({ notificacoes: [] });
  try {
    return NextResponse.json({ notificacoes: await notificacoesDoEscopo(email, escopo) });
  } catch (error) {
    console.error("[notificacoes] falha ao montar", error);
    return NextResponse.json({ error: "Não foi possível carregar as notificações." }, { status: 502 });
  }
});

// Marca como lidas. Só grava ids que estão no sino de quem pede.
export const POST = withAuthenticatedRoute(async (req, { email }) => {
  const corpo = (await req.json().catch(() => null)) as { grupo?: string; ids?: unknown } | null;
  const escopo = await escopoPedido(email, corpo?.grupo);
  if (!escopo || !Array.isArray(corpo?.ids)) return NextResponse.json({ error: "Pedido inválido." }, { status: 400 });
  const validas = new Set((await notificacoesDoEscopo(email, escopo)).map((item) => item.id));
  await marcarNotificacoesLidas(email, corpo.ids.filter((id): id is string => typeof id === "string" && validas.has(id)));
  return new Response(null, { status: 204 });
});
