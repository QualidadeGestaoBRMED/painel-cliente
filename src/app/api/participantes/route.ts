import { NextResponse } from "next/server";

import { listarParticipantes } from "@/src/lib/copsoq-api";
import { withPesquisaRoute } from "@/src/lib/pesquisa-route";

// Participantes de uma pesquisa, só leitura. O COPSOQ já devolve e-mail, telefone e documento
// mascarados; cadastro e reenvio continuam no painel-copsoq.
export const GET = withPesquisaRoute(async ({ avaliacaoId }) =>
  NextResponse.json({ participantes: await listarParticipantes(avaliacaoId) }),
);
