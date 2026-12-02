import "server-only";

import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { pode, type Perfil, type Permissao } from "@/src/modulos/acesso/perfis";
import { perfilDe } from "@/src/modulos/acesso/servidor";

export type ContextoDaRota = { email: string; perfil: Perfil };

// Toda rota de API passa por aqui: sessão válida e perfil vindo do banco a cada chamada, então tirar
// o acesso de alguém vale na hora, mesmo com a sessão aberta.
export function comSessao(handler: (req: Request, ctx: ContextoDaRota) => Promise<Response>) {
  return async (req: Request): Promise<Response> => {
    const session = await auth();
    const email = session?.user?.email?.toLowerCase();
    if (!email) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    const perfil = await perfilDe(email);
    if (!perfil) return NextResponse.json({ error: "Sem acesso ao painel." }, { status: 403 });
    return handler(req, { email, perfil });
  };
}

export function comPermissao(permissao: Permissao, handler: (req: Request, ctx: ContextoDaRota) => Promise<Response>) {
  return comSessao(async (req, ctx) => {
    if (!pode(ctx.perfil, permissao)) return NextResponse.json({ error: "Sem permissão para esta área." }, { status: 403 });
    return handler(req, ctx);
  });
}
