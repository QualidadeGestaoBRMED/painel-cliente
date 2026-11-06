import { NextResponse } from "next/server";

import { dispararReenvio, fetchReenvioElegibilidade, ReenvioRemoteError } from "@/src/core/repositories/reenvio-remote.repository";
import { withOperatorRoute } from "@/src/lib/api-route";
import { parseAvaliacaoId, rateLimited } from "@/src/lib/participantes-route";
import { tryAcquireLock } from "@/src/lib/rate-limit";

// Reenvio do questionário em lote, para quem ainda não respondeu: Jornada → COPSOQ
// (`/v1/campaigns/{avaliacao_id}/reminders`, sem participante = todos os elegíveis).
// Trava de 20s por pesquisa: um clique duplo, duas abas ou duas pessoas confirmando juntas não
// mandam a mensagem duas vezes para centenas de pessoas.
const TRAVA_MS = 20_000;

function erroRemoto(error: unknown, fallback: string) {
  if (error instanceof ReenvioRemoteError) {
    // 401/500 são configuração nossa; 404/409/429 vêm com mensagem apresentável.
    const status = error.status === 401 || error.status === 500 ? 502 : error.status;
    return NextResponse.json({ error: error.message }, { status });
  }
  return NextResponse.json({ error: fallback }, { status: 502 });
}

// Consulta pura: quem receberia e quando foi o último envio. Não dispara nada.
export const GET = withOperatorRoute<{ avaliacaoId: string }>(async (_req, { email }, params) => {
  const limited = rateLimited("reenvio-lote-consulta", email, 20);
  if (limited) return limited;
  const id = parseAvaliacaoId(params.avaliacaoId);
  if (!id) return NextResponse.json({ error: "Pesquisa inválida." }, { status: 400 });
  try {
    const elegibilidade = await fetchReenvioElegibilidade(id);
    if (!elegibilidade.elegivel) return NextResponse.json({ elegivel: false, descricao: elegibilidade.descricao });
    const destinatarios = elegibilidade.destinatarios ?? [];
    // A contagem sai da lista: a API já mandou total e lista divergentes.
    return NextResponse.json({ elegivel: true, total: destinatarios.length, destinatarios, ultimoEnvioEm: elegibilidade.ultimo_envio_em });
  } catch (error) {
    return erroRemoto(error, "Falha ao consultar o reenvio.");
  }
});

export const POST = withOperatorRoute<{ avaliacaoId: string }>(async (_req, { email }, params) => {
  const limited = rateLimited("reenvio-lote", email, 5);
  if (limited) return limited;
  const id = parseAvaliacaoId(params.avaliacaoId);
  if (!id) return NextResponse.json({ error: "Pesquisa inválida." }, { status: 400 });
  if (!tryAcquireLock(`reenvio-lote:${id}`, TRAVA_MS)) {
    return NextResponse.json({ error: "Esta pesquisa acabou de ser reenviada. Aguarde alguns segundos." }, { status: 429 });
  }
  try {
    const resultado = await dispararReenvio(id, email);
    console.log(`[reenvio-lote] disparado por ${email} avaliacao=${id} enviados=${resultado.enviados_para}`);
    return NextResponse.json(resultado);
  } catch (error) {
    return erroRemoto(error, "Falha ao reenviar o questionário.");
  }
});
