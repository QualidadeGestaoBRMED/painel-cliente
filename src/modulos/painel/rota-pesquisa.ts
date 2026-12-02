import "server-only";

import { NextResponse } from "next/server";

import { CopsoqApiError } from "@/src/fontes/copsoq";
import { comSessao } from "@/src/modulos/acesso/rotas";
import { podeVerPesquisa } from "@/src/modulos/painel/servidor";
import { checkRateLimit } from "@/src/compartilhado/rate-limit";

// Rotas que leem uma pesquisa no COPSOQ (`?cardId=` é o id da avaliação): exigem sessão, um id
// numérico e que a pesquisa seja de uma unidade que o e-mail vê. Fora do escopo responde 404, como
// se não existisse, para não confirmar ids de outros clientes.
export function withPesquisaRoute(
  handler: (ctx: { email: string; avaliacaoId: string }) => Promise<Response>,
  { maxPorMinuto = 30 }: { maxPorMinuto?: number } = {},
) {
  return comSessao(async (req, { email }) => {
    const avaliacaoId = String(new URL(req.url).searchParams.get("cardId") ?? "").trim();
    if (!/^\d+$/.test(avaliacaoId)) return NextResponse.json({ error: "Informe um card id numérico." }, { status: 400 });

    const limite = checkRateLimit(`pesquisa:${new URL(req.url).pathname}:${email}`, { windowMs: 60_000, max: maxPorMinuto });
    if (!limite.allowed) {
      return NextResponse.json(
        { error: "Muitas consultas seguidas. Aguarde um instante." },
        { status: 429, headers: { "Retry-After": String(limite.retryAfterSeconds) } },
      );
    }

    if (!(await podeVerPesquisa(email, avaliacaoId))) {
      return NextResponse.json({ error: "Pesquisa não encontrada." }, { status: 404 });
    }
    try {
      return await handler({ email, avaliacaoId });
    } catch (error) {
      if (error instanceof CopsoqApiError) {
        return NextResponse.json({ error: error.message }, { status: error.status === 404 ? 404 : 502 });
      }
      throw error;
    }
  });
}
