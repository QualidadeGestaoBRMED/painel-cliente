import "server-only";

import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { ehAdmin } from "@/src/lib/acesso";

export type AuthenticatedContext = { email: string };

// Rotas de API que exigem sessão: 401 padronizado e o e-mail (minúsculo) já lido da sessão.
export function withAuthenticatedRoute(handler: (req: Request, ctx: AuthenticatedContext) => Promise<Response>) {
  return async (req: Request): Promise<Response> => {
    const session = await auth();
    const email = session?.user?.email?.toLowerCase();
    if (!email) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    return handler(req, { email });
  };
}

// Aba Admin: só quem está em ALLOWED_EMAILS_NR_01.
export function withAdminRoute(handler: (req: Request, ctx: AuthenticatedContext) => Promise<Response>) {
  return withAuthenticatedRoute(async (req, ctx) => {
    if (!ehAdmin(ctx.email)) return NextResponse.json({ error: "Só o admin acessa esta área." }, { status: 403 });
    return handler(req, ctx);
  });
}
