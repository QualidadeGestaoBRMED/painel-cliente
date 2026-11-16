import "server-only";

import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { acessoDe, pode, type Acesso, type Permissao } from "@/src/lib/acesso";

export type AuthenticatedContext = { email: string; acesso: Acesso };

// Wrapper para rotas de API que exigem sessão NextAuth autenticada.
// Padroniza a resposta 401 e centraliza a leitura da sessão.
//
// Uso:
//   export const POST = withAuthenticatedRoute(async (req, { email }) => {
//     // sua lógica aqui — email já é válido
//   });
//
// Para rotas que precisam de stream (Response cru), o handler pode retornar
// Response em vez de NextResponse — o wrapper aceita ambos.
export function withAuthenticatedRoute(
  handler: (req: Request, ctx: AuthenticatedContext) => Promise<Response>,
) {
  return async (req: Request): Promise<Response> => {
    const session = await auth();
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }
    return handler(req, { email: session.user.email, acesso: await acessoDe(session.user.email) });
  };
}

// Rotas do painel operacional: além da sessão, exigem acesso ao operacional (superadmin, ou
// operacional cadastrado). A permissão de cada ação a Jornada confere de novo (403 com o motivo).
// `params` são os segmentos dinâmicos da rota, já resolvidos.
export function withOperatorRoute<P extends Record<string, string> = Record<string, never>>(
  handler: (req: Request, ctx: AuthenticatedContext, params: P) => Promise<Response>,
  permissao: Permissao = "view",
) {
  return async (req: Request, route: { params: Promise<P> }): Promise<Response> => {
    const session = await auth();
    const email = session?.user?.email;
    if (!email) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    const acesso = await acessoDe(email);
    if (!pode(acesso, permissao)) {
      return NextResponse.json({ error: "Sem permissão para esta ação." }, { status: 403 });
    }
    return handler(req, { email, acesso }, await route.params);
  };
}

// Configurações: só o superadmin.
export function withSuperadminRoute<P extends Record<string, string> = Record<string, never>>(
  handler: (req: Request, ctx: AuthenticatedContext, params: P) => Promise<Response>,
) {
  return async (req: Request, route: { params: Promise<P> }): Promise<Response> => {
    const session = await auth();
    const email = session?.user?.email;
    if (!email) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    const acesso = await acessoDe(email);
    if (acesso.papel !== "superadmin") {
      return NextResponse.json({ error: "Só o superadmin acessa as Configurações." }, { status: 403 });
    }
    return handler(req, { email, acesso }, await route.params);
  };
}
