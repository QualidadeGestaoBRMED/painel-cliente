import { NextResponse } from "next/server";

import { copsoq } from "@/src/fontes/copsoq";
import { setoresPorGhe } from "@/src/modulos/painel/dominio/quorum";
import { withPesquisaRoute } from "@/src/modulos/painel/rota-pesquisa";

// Participação por setor dentro de cada GHE (respostas sobre o total do setor), lida do COPSOQ quando o
// cliente expande um GHE em "Como está a participação".
export const GET = withPesquisaRoute(async ({ avaliacaoId }) => NextResponse.json({ setores: setoresPorGhe(await copsoq.setores(avaliacaoId)) }));
