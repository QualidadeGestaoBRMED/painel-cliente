import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { log } from "@/src/infra/log";
import { CABECALHO_REQUEST_ID, contextoDe } from "@/src/infra/requisicao";

// Toda página passa por aqui: sem sessão, vai para o login; com sessão, segue. Cada passagem ganha um
// request id (devolvido no cabeçalho da resposta) e uma linha de log com IP e e-mail, para auditoria.
// Com uma função própria o Auth.js não aplica o callback `authorized`, por isso a regra está aqui.
export const proxy = auth((req) => {
  const ctx = contextoDe(req.headers);
  const { pathname } = req.nextUrl;
  const email = req.auth?.user?.email?.toLowerCase() ?? null;
  const liberada = pathname.startsWith("/login") || Boolean(email);

  let resposta: NextResponse;
  if (liberada) {
    const cabecalhos = new Headers(req.headers);
    cabecalhos.set(CABECALHO_REQUEST_ID, ctx.requestId);
    resposta = NextResponse.next({ request: { headers: cabecalhos } });
  } else {
    const login = req.nextUrl.clone();
    login.pathname = "/login";
    login.search = "";
    login.searchParams.set("callbackUrl", req.nextUrl.href);
    resposta = NextResponse.redirect(login);
  }
  resposta.headers.set(CABECALHO_REQUEST_ID, ctx.requestId);
  log.info("http.pagina", { metodo: req.method, caminho: pathname, status: resposta.status, email, ...ctx });
  return resposta;
});

export const config = {
  // Exclui arquivos estáticos (logos/imagens em /public) para o login não
  // quebrar; rotas /api se protegem sozinhas (comSessao) e registram o próprio log.
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|webp|ico)).*)"],
};
