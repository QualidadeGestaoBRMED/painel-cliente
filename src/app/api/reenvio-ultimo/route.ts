import { NextResponse } from "next/server";

import { ultimoEnvio } from "@/src/modulos/painel/dominio/envio";
import { copsoq } from "@/src/fontes/copsoq";
import { withPesquisaRoute } from "@/src/modulos/painel/rota-pesquisa";

// Último envio (ou reenvio) do questionário aos colaboradores, para a linha do tempo do cliente:
// a notificação mais recente na lista de participantes do COPSOQ.
export const GET = withPesquisaRoute(async ({ avaliacaoId }) =>
  NextResponse.json({ ultimoEnvioEm: ultimoEnvio(await copsoq.participantes(avaliacaoId)) }),
);
