import "server-only";

import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { isNr1Operator } from "@/src/lib/nr1-access";

export type AuthenticatedContext = { email: string };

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
    return handler(req, { email: session.user.email });
  };
}

// Rotas do painel operacional: além da sessão, exigem o e-mail em `ALLOWED_EMAILS_NR_01`.
// `params` são os segmentos dinâmicos da rota, já resolvidos.
export function withOperatorRoute<P extends Record<string, string> = Record<string, never>>(
  handler: (req: Request, ctx: AuthenticatedContext, params: P) => Promise<Response>,
) {
  return async (req: Request, route: { params: Promise<P> }): Promise<Response> => {
    const session = await auth();
    const email = session?.user?.email;
    if (!email) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    if (!isNr1Operator(email)) {
      return NextResponse.json({ error: "Sem permissão para o painel operacional." }, { status: 403 });
    }
    return handler(req, { email }, await route.params);
  };
}
