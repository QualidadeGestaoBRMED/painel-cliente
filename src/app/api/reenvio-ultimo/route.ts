import { NextResponse } from "next/server";

import { ultimoEnvio } from "@/src/core/services/participante-envio.service";
import { listarParticipantes } from "@/src/lib/copsoq-api";
import { withPesquisaRoute } from "@/src/lib/pesquisa-route";

// Último envio (ou reenvio) do questionário aos colaboradores, para a linha do tempo do cliente:
// a notificação mais recente na lista de participantes do COPSOQ.
export const GET = withPesquisaRoute(async ({ avaliacaoId }) =>
  NextResponse.json({ ultimoEnvioEm: ultimoEnvio(await listarParticipantes(avaliacaoId)) }),
);
