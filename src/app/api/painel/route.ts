import { NextResponse } from "next/server";

import { comSessao } from "@/src/modulos/acesso/rotas";
import { escopoDe } from "@/src/modulos/acesso/servidor";
import { painelDoEscopo } from "@/src/modulos/painel/servidor";

// Painel do cliente montado do snapshot do Pipefy, recortado no servidor pelo que o e-mail pode
// ver. `?grupo=<grupo_id>` escolhe entre os grupos do e-mail; sem ele, vale o primeiro.
// `grupos` vai junto para o seletor de quem tem mais de um.
export const GET = comSessao(async (req, { email }) => {
  try {
    const escopos = await escopoDe(email);
    const grupos = escopos.map((escopo) => ({ id: escopo.grupoId, nome: escopo.grupoNome }));
    const pedido = new URL(req.url).searchParams.get("grupo")?.trim();
    const escopo = pedido ? escopos.find((item) => item.grupoId === pedido) : escopos[0];
    if (!escopo) {
      if (pedido) return NextResponse.json({ error: "Grupo não encontrado." }, { status: 404 });
      return NextResponse.json({ grupos, painel: null });
    }
    return NextResponse.json({ grupos, grupoId: escopo.grupoId, painel: await painelDoEscopo(escopo) });
  } catch (error) {
    console.error("[painel] falha ao montar", error);
    return NextResponse.json({ error: "Não foi possível montar o painel agora." }, { status: 502 });
  }
});
