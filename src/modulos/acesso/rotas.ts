import "server-only";

import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { pode, type Identidade, type Permissao } from "@/src/modulos/acesso/perfis";
import { identidadeDe } from "@/src/modulos/acesso/servidor";

export type ContextoDaRota = { email: string; quem: Identidade };

// Toda rota de API passa por aqui: sessão válida e perfil e escopos vindos do banco a cada chamada,
// então tirar o acesso de alguém vale na hora, mesmo com a sessão aberta.
export function comSessao(handler: (req: Request, ctx: ContextoDaRota) => Promise<Response>) {
  return async (req: Request): Promise<Response> => {
    const session = await auth();
    const email = session?.user?.email?.toLowerCase();
    if (!email) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    const quem = await identidadeDe(email);
    if (!quem) return NextResponse.json({ error: "Sem acesso ao painel." }, { status: 403 });
    return handler(req, { email, quem });
  };
}

// Basta um dos escopos.
export function comPermissao(permissoes: Permissao | Permissao[], handler: (req: Request, ctx: ContextoDaRota) => Promise<Response>) {
  const lista = Array.isArray(permissoes) ? permissoes : [permissoes];
  return comSessao(async (req, ctx) => {
    if (!pode(ctx.quem, ...lista)) return NextResponse.json({ error: "Sem permissão para esta ação." }, { status: 403 });
    return handler(req, ctx);
  });
}
