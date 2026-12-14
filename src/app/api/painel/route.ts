import { NextResponse } from "next/server";

import { log } from "@/src/infra/log";
import { comSessao } from "@/src/modulos/acesso/rotas";
import { escoposDoPainel, funcionalidadesDoEscopo, painelDoEscopo } from "@/src/modulos/painel/servidor";

// Painel do cliente montado do snapshot do Pipefy, recortado no servidor pelo que o e-mail pode
// ver. `?grupo=<grupo_id>` escolhe entre os grupos do e-mail; sem ele, vale o primeiro.
// `grupos` vai junto para o seletor de quem tem mais de um; para o super admin, todos os grupos do BR NET
// com NR-01, e os ainda não liberados ao cliente vêm marcados no nome. `funcionalidades`: o que o perfil
// do e-mail neste grupo vê (a tela esconde o resto; as rotas também recusam).
export const GET = comSessao(async (req, { email, req: ctx }) => {
  try {
    const escopos = await escoposDoPainel(email);
    const grupos = escopos.map((escopo) => ({ id: escopo.grupoId, nome: escopo.liberado ? escopo.grupoNome : `${escopo.grupoNome} (não liberado)` }));
    const pedido = new URL(req.url).searchParams.get("grupo")?.trim();
    const escopo = pedido ? escopos.find((item) => item.grupoId === pedido) : escopos[0];
    if (!escopo) {
      if (pedido) return NextResponse.json({ error: "Grupo não encontrado." }, { status: 404 });
      return NextResponse.json({ grupos, painel: null, funcionalidades: [] });
    }
    const [painel, funcionalidades] = await Promise.all([painelDoEscopo(escopo), funcionalidadesDoEscopo(escopo)]);
    return NextResponse.json({ grupos, grupoId: escopo.grupoId, painel, funcionalidades });
  } catch (error) {
    log.error("painel.falha_ao_montar", { email, erro: error, ...ctx });
    return NextResponse.json({ error: "Não foi possível montar o painel agora." }, { status: 502 });
  }
});
