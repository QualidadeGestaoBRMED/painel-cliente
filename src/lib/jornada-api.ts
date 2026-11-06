import "server-only";

import type { ClientePainel } from "@/src/types/cliente";

// Cliente do servidor Jornada (painel-nr01-cliente-back). Só roda no servidor: o navegador
// nunca vê a chave nem fala direto com a API. A resposta do dashboard já é o `ClientePainel`
// pronto (projeção por grupo montada no back), então aqui não há tradução de formato.
export const JORNADA_API_URL_ENV = "JORNADA_API_URL";
export const JORNADA_API_KEY_ENV = "JORNADA_API_KEY";

export class JornadaApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "JornadaApiError";
  }
}

export function jornadaConfig() {
  const baseUrl = (process.env[JORNADA_API_URL_ENV] ?? "").trim().replace(/\/+$/, "");
  const apiKey = (process.env[JORNADA_API_KEY_ENV] ?? "").trim();
  // Sem fallback: falta de configuração falha alto em vez de cair num host qualquer.
  if (!baseUrl || !apiKey) {
    throw new JornadaApiError(`Configure ${JORNADA_API_URL_ENV} e ${JORNADA_API_KEY_ENV}.`, 500);
  }
  return { baseUrl, apiKey };
}

// Quem agiu, para o evento da Jornada e para a trilha do COPSOQ (`X-Operator-Email`). Até o
// login do BR NET, só a operação BR MED (Google) opera participantes, daí `staff:`. Sessão com
// e-mail estranho fica sem cabeçalho: a leitura passa e a escrita volta 400 do back.
export function actorHeader(email: string | null | undefined): Record<string, string> {
  const valor = String(email ?? "").trim();
  const valido = valor.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor);
  return valido ? { "X-Actor": `staff:${valor}` } : {};
}

// Painel pronto do grupo. `null` quando o grupo não existe na Jornada (404): a tela mostra o
// estado vazio em vez de erro.
export async function getGroupDashboard(groupId: string): Promise<ClientePainel | null> {
  const { baseUrl, apiKey } = jornadaConfig();
  const response = await fetch(`${baseUrl}/v1/groups/${encodeURIComponent(groupId)}/dashboard`, {
    headers: { "X-Api-Key": apiKey, Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new JornadaApiError(`Jornada respondeu ${response.status} ao montar o painel.`, response.status);
  }
  return (await response.json()) as ClientePainel;
}

// Repassa uma chamada à Jornada e devolve status e corpo como vieram. Serve às rotas que só
// fazem ponte (unidades, solicitação): a tela trata os erros da Jornada direto.
export async function jornadaForward(
  path: string,
  init: { method?: string; body?: BodyInit; email?: string | null; headers?: Record<string, string> } = {},
): Promise<Response> {
  let config: ReturnType<typeof jornadaConfig>;
  try {
    config = jornadaConfig();
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 500 });
  }
  try {
    const response = await fetch(`${config.baseUrl}/v1${path}`, {
      method: init.method ?? "GET",
      headers: {
        "X-Api-Key": config.apiKey,
        Accept: "application/json",
        // Corpo em texto é JSON; FormData leva o próprio Content-Type com o boundary.
        ...(typeof init.body === "string" ? { "Content-Type": "application/json" } : {}),
        ...actorHeader(init.email),
        ...init.headers,
      },
      body: init.body,
      cache: "no-store",
      signal: AbortSignal.timeout(90_000),
    });
    // 204/205/304 não podem levar corpo: montar o Response com "{}" lança e viraria um 502 falso.
    if ([204, 205, 304].includes(response.status)) return new Response(null, { status: response.status });
    const text = await response.text();
    return new Response(text || "{}", {
      status: response.status,
      headers: { "Content-Type": "application/json" },
    });
  } catch {
    return Response.json({ error: "A Jornada não respondeu." }, { status: 502 });
  }
}

// Arquivo da Jornada (relatório anexado) repassado como veio: `jornadaForward` lê o corpo como texto.
export async function jornadaDownload(path: string, email: string | null): Promise<Response> {
  let config: ReturnType<typeof jornadaConfig>;
  try {
    config = jornadaConfig();
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 500 });
  }
  try {
    const response = await fetch(`${config.baseUrl}/v1${path}`, {
      headers: { "X-Api-Key": config.apiKey, ...actorHeader(email) },
      cache: "no-store",
      signal: AbortSignal.timeout(90_000),
    });
    if (!response.ok) return new Response(await response.text(), { status: response.status, headers: { "Content-Type": "application/json" } });
    const headers = new Headers();
    for (const name of ["Content-Type", "Content-Disposition"]) {
      const value = response.headers.get(name);
      if (value) headers.set(name, value);
    }
    return new Response(response.body, { status: 200, headers });
  } catch {
    return Response.json({ error: "A Jornada não respondeu." }, { status: 502 });
  }
}
