import { NextResponse } from "next/server";

import { copsoq } from "@/src/fontes/copsoq";
import { withPesquisaRoute } from "@/src/modulos/painel/rota-pesquisa";

// Participantes de uma pesquisa, só leitura. O COPSOQ já devolve e-mail, telefone e documento
// mascarados; cadastro e reenvio continuam no painel-copsoq. Só para os perfis com a funcionalidade
// Participantes ligada (por padrão, o Ponto focal).
export const GET = withPesquisaRoute(
  async ({ avaliacaoId }) => NextResponse.json({ participantes: await copsoq.participantes(avaliacaoId) }),
  { funcionalidade: "participantes" },
);
