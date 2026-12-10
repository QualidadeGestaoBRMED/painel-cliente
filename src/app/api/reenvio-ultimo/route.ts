import { NextResponse } from "next/server";

import { reenviosDaPesquisa, ultimoEnvio } from "@/src/modulos/painel/dominio/envio";
import { copsoq } from "@/src/fontes/copsoq";
import { withPesquisaRoute } from "@/src/modulos/painel/rota-pesquisa";

// Último envio (ou reenvio) do questionário aos colaboradores e quantos reenvios houve, para a linha
// do tempo do cliente, a partir da lista de participantes do COPSOQ.
export const GET = withPesquisaRoute(async ({ avaliacaoId }) => {
  const participantes = await copsoq.participantes(avaliacaoId);
  return NextResponse.json({ ultimoEnvioEm: ultimoEnvio(participantes), reenvios: reenviosDaPesquisa(participantes) });
});
