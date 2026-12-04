import { NextResponse } from "next/server";

import { registrarEvento } from "@/src/infra/trilha";
import { comPermissao } from "@/src/modulos/acesso/rotas";
import { DEFINICOES, REGRAS_PADRAO, validarRegra } from "@/src/modulos/regras/dominio";
import { alteracoesDasRegras, regras, salvarRegra } from "@/src/modulos/regras/servidor";

// Regras do sistema (só super admin): valores em vigor, padrões e quem alterou por último.
export const GET = comPermissao("manage_settings", async () =>
  NextResponse.json({ definicoes: DEFINICOES, valores: await regras(), padrao: REGRAS_PADRAO, alteracoes: await alteracoesDasRegras() }),
);

export const PUT = comPermissao("manage_settings", async (req, { email, req: ctx }) => {
  const corpo = (await req.json().catch(() => null)) as { chave?: unknown; valor?: unknown } | null;
  const valida = validarRegra(String(corpo?.chave ?? ""), corpo?.valor);
  if (!valida) return NextResponse.json({ error: "Valor inválido para esta regra." }, { status: 422 });
  await salvarRegra(valida.chave, valida.valor, email);
  await registrarEvento({ acao: "admin.regra_alterada", email, alvo: valida.chave, detalhes: { valor: valida.valor } }, ctx);
  return new Response(null, { status: 204 });
});
