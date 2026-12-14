import { NextResponse } from "next/server";

import { registrarEvento } from "@/src/infra/trilha";
import { FUNCIONALIDADES, MATRIZ_PADRAO } from "@/src/modulos/acesso/funcionalidades";
import { comPermissao } from "@/src/modulos/acesso/rotas";
import { DEFINICOES, REGRAS_PADRAO, validarRegra } from "@/src/modulos/regras/dominio";
import { alteracoesDasRegras, matrizDeFuncionalidades, regras, salvarRegra } from "@/src/modulos/regras/servidor";

// Regras do sistema (só super admin): valores em vigor, padrões e quem alterou por último, mais o que
// cada perfil do cliente vê no painel.
export const GET = comPermissao("manage_settings", async () => {
  const [valores, matriz, alteracoes] = await Promise.all([regras(), matrizDeFuncionalidades(), alteracoesDasRegras()]);
  return NextResponse.json({
    definicoes: DEFINICOES,
    valores,
    padrao: REGRAS_PADRAO,
    alteracoes,
    funcionalidades: { definicoes: FUNCIONALIDADES, matriz, padrao: MATRIZ_PADRAO },
  });
});

export const PUT = comPermissao("manage_settings", async (req, { email, req: ctx }) => {
  const corpo = (await req.json().catch(() => null)) as { chave?: unknown; valor?: unknown } | null;
  const valida = validarRegra(String(corpo?.chave ?? ""), corpo?.valor);
  if (!valida) return NextResponse.json({ error: "Valor inválido para esta regra." }, { status: 422 });
  await salvarRegra(valida.chave, valida.valor, email);
  await registrarEvento({ acao: "admin.regra_alterada", email, alvo: valida.chave, detalhes: { valor: valida.valor } }, ctx);
  return new Response(null, { status: 204 });
});
