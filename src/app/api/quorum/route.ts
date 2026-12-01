import { NextResponse } from "next/server";

import { quorumDoCopsoq } from "@/src/core/services/cliente-quorum.service";
import { statusQuorum } from "@/src/lib/copsoq-api";
import { withPesquisaRoute } from "@/src/lib/pesquisa-route";

// Quórum ao vivo de uma pesquisa, com os GHEs, direto do COPSOQ. A home traz a cópia do snapshot.
export const GET = withPesquisaRoute(async ({ avaliacaoId }) =>
  NextResponse.json(quorumDoCopsoq(await statusQuorum(avaliacaoId))),
);
