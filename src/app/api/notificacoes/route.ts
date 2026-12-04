import { NextResponse } from "next/server";

import { log } from "@/src/infra/log";
import { comSessao } from "@/src/modulos/acesso/rotas";
import { marcarNotificacoesLidas } from "@/src/modulos/painel/repositorio";
import { escoposDoPainel, notificacoesDoEscopo } from "@/src/modulos/painel/servidor";

async function escopoPedido(email: string, grupoId: string | null | undefined) {
  return (await escoposDoPainel(email)).find((escopo) => escopo.grupoId === grupoId?.trim()) ?? null;
}

// Sino do topo: quórum atingido nas pesquisas das unidades que o e-mail vê (`?grupo=<grupo_id>`).
export const GET = comSessao(async (req, { email, req: ctx }) => {
  const escopo = await escopoPedido(email, new URL(req.url).searchParams.get("grupo"));
  if (!escopo) return NextResponse.json({ notificacoes: [] });
  try {
    return NextResponse.json({ notificacoes: await notificacoesDoEscopo(email, escopo) });
  } catch (error) {
    log.error("notificacoes.falha_ao_montar", { email, erro: error, ...ctx });
    return NextResponse.json({ error: "Não foi possível carregar as notificações." }, { status: 502 });
  }
});

// Marca como lidas. Só grava ids que estão no sino de quem pede.
export const POST = comSessao(async (req, { email }) => {
  const corpo = (await req.json().catch(() => null)) as { grupo?: string; ids?: unknown } | null;
  const escopo = await escopoPedido(email, corpo?.grupo);
  if (!escopo || !Array.isArray(corpo?.ids)) return NextResponse.json({ error: "Pedido inválido." }, { status: 400 });
  const validas = new Set((await notificacoesDoEscopo(email, escopo)).map((item) => item.id));
  await marcarNotificacoesLidas(email, corpo.ids.filter((id): id is string => typeof id === "string" && validas.has(id)));
  return new Response(null, { status: 204 });
});
