import { NextResponse } from "next/server";

import { quorumDoCopsoq } from "@/src/modulos/painel/dominio/quorum";
import { copsoq } from "@/src/fontes/copsoq";
import { withPesquisaRoute } from "@/src/modulos/painel/rota-pesquisa";

// Quórum ao vivo de uma pesquisa, com os GHEs, direto do COPSOQ. A home traz a cópia do snapshot.
export const GET = withPesquisaRoute(async ({ avaliacaoId }) =>
  NextResponse.json(quorumDoCopsoq(await copsoq.quorum(avaliacaoId))),
);
