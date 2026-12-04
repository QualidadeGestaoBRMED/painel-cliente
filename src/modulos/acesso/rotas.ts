import "server-only";

import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { checkRateLimit } from "@/src/compartilhado/rate-limit";
import { log } from "@/src/infra/log";
import { CABECALHO_REQUEST_ID, contextoDe, type ContextoDaRequisicao } from "@/src/infra/requisicao";
import { pode, type Identidade, type Permissao } from "@/src/modulos/acesso/perfis";
import { identidadeDe } from "@/src/modulos/acesso/servidor";

export type ContextoDaRota = { email: string; quem: Identidade; req: ContextoDaRequisicao };

// Teto por IP em todas as rotas de API, antes mesmo da sessão: segura varredura e abuso de um mesmo
// endereço. Em memória (por instância): é a primeira barreira, não a única; o login tem o seu no banco.
const CHAMADAS_POR_IP = { windowMs: 60_000, max: 300 };

// Toda rota de API passa por aqui: sessão válida e perfil e escopos vindos do banco a cada chamada,
// então tirar o acesso de alguém vale na hora, mesmo com a sessão aberta. Cada chamada vira uma linha de
// log com IP, e-mail, status e duração; a resposta leva o request id.
export function comSessao(handler: (req: Request, ctx: ContextoDaRota) => Promise<Response>) {
  return async (req: Request): Promise<Response> => {
    const inicio = Date.now();
    const ctx = contextoDe(req.headers);
    let email: string | null = null;
    let resposta: Response;
    try {
      resposta = await atender();
    } catch (erro) {
      log.error("http.api.erro", { metodo: req.method, caminho: new URL(req.url).pathname, email, erro, ...ctx });
      resposta = NextResponse.json({ error: "Erro interno." }, { status: 500 });
    }
    resposta.headers.set(CABECALHO_REQUEST_ID, ctx.requestId);
    const nivel = resposta.status === 429 || resposta.status === 401 || resposta.status === 403 ? "warn" : "info";
    log[nivel]("http.api", { metodo: req.method, caminho: new URL(req.url).pathname, status: resposta.status, ms: Date.now() - inicio, email, ...ctx });
    return resposta;

    async function atender(): Promise<Response> {
      const limite = checkRateLimit(`api:ip:${ctx.ip}`, CHAMADAS_POR_IP);
      if (!limite.allowed) {
        return NextResponse.json(
          { error: "Muitas requisições seguidas. Aguarde um instante." },
          { status: 429, headers: { "Retry-After": String(limite.retryAfterSeconds) } },
        );
      }
      const session = await auth();
      email = session?.user?.email?.toLowerCase() ?? null;
      if (!email) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
      const quem = await identidadeDe(email);
      if (!quem) return NextResponse.json({ error: "Sem acesso ao painel." }, { status: 403 });
      return handler(req, { email, quem, req: ctx });
    }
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
