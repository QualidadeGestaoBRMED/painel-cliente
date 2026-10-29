import { NextResponse } from "next/server";

import { withAuthenticatedRoute } from "@/src/lib/api-route";
import { jornadaForward } from "@/src/lib/jornada-api";
import { parseJornadaId } from "@/src/lib/operacional-route";
import { readJsonBody } from "@/src/lib/participantes-route";

const KIND = { visita: "visit", apresentacao: "presentation" } as const;

type Corpo = { demandaId?: string; tipo?: string; opcaoId?: string; versao?: number; chave?: string };

// O cliente escolhe uma das datas que a BR MED sugeriu. `chave` identifica a tentativa: um clique
// repetido (ou a rede reenviando) não confirma duas vezes.
export const POST = withAuthenticatedRoute(async (req, { email }) => {
  const corpo = (await readJsonBody<Corpo>(req)) ?? {};
  const demanda = parseJornadaId(corpo.demandaId);
  const opcao = parseJornadaId(corpo.opcaoId);
  const kind = KIND[corpo.tipo as keyof typeof KIND];
  const chave = String(corpo.chave ?? "");
  if (!demanda || !opcao || !kind || !Number.isInteger(corpo.versao) || !/^[\w-]{8,64}$/.test(chave)) {
    return NextResponse.json({ error: "Escolha inválida." }, { status: 400 });
  }
  return jornadaForward(`/demands/${demanda}/schedules/${kind}/choice`, {
    method: "POST",
    body: JSON.stringify({ option_id: opcao, version: corpo.versao }),
    headers: { "Idempotency-Key": chave },
    email,
  });
});
