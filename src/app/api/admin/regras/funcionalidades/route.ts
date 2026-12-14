import { NextResponse } from "next/server";

import { registrarEvento } from "@/src/infra/trilha";
import { validarFuncionalidade } from "@/src/modulos/acesso/funcionalidades";
import { comPermissao } from "@/src/modulos/acesso/rotas";
import { salvarFuncionalidade } from "@/src/modulos/regras/servidor";

// Liga ou desliga uma funcionalidade do painel do cliente para um perfil (só super admin).
export const PUT = comPermissao("manage_settings", async (req, { email, req: ctx }) => {
  const corpo = (await req.json().catch(() => null)) as { funcionalidade?: unknown; perfil?: unknown; ligada?: unknown } | null;
  const valida = validarFuncionalidade(corpo?.funcionalidade, corpo?.perfil, corpo?.ligada);
  if (!valida) return NextResponse.json({ error: "Funcionalidade, perfil ou valor inválido." }, { status: 422 });
  await salvarFuncionalidade(valida.id, valida.perfil, valida.ligada, email);
  await registrarEvento(
    { acao: "admin.funcionalidade_alterada", email, alvo: valida.id, detalhes: { perfil: valida.perfil, ligada: valida.ligada } },
    ctx,
  );
  return new Response(null, { status: 204 });
});
