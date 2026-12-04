// Quem fez a requisição (IP, navegador, request id), para logs, trilha de auditoria e limite por IP.
// Sem server-only: o proxy também usa.
import { env } from "@/src/config";
import { ipDoCliente } from "@/src/infra/ip";

export type ContextoDaRequisicao = { ip: string; userAgent: string | null; requestId: string };

export const CABECALHO_REQUEST_ID = "x-request-id";

export function contextoDe(cabecalhos: Headers): ContextoDaRequisicao {
  return {
    ip: ipDoCliente(cabecalhos, env.proxiesConfiaveis()),
    userAgent: cabecalhos.get("user-agent")?.slice(0, 300) ?? null,
    // O proxy carimba as páginas; numa rota de API ou server action sem carimbo, gera um.
    requestId: cabecalhos.get(CABECALHO_REQUEST_ID) ?? crypto.randomUUID(),
  };
}

// Em server actions e callbacks do Auth.js, que não recebem a Request: lê os cabeçalhos do Next.
export async function contextoAtual(): Promise<ContextoDaRequisicao> {
  const { headers } = await import("next/headers");
  return contextoDe(new Headers(await headers()));
}
