import "server-only";

import { NOMES, env } from "@/src/config";

// Cliente mínimo da API GraphQL do Pipefy (PIPEFY_TOKEN), só leitura. Usado para o que o snapshot não
// guarda: o registro da tabela "DB - BR NET" ligado ao card.

const ENDPOINT = "https://api.pipefy.com/graphql";
// "[New] Informar a empresa (BR NET)": conexão com a tabela "DB - BR NET".
export const CAMPO_EMPRESA = "new_informar_a_empresa_br_net";

async function graphql<T>(query: string): Promise<T> {
  const token = env.pipefyToken();
  if (!token) throw new Error(`Configure ${NOMES.pipefyToken}.`);
  const resposta = await fetch(ENDPOINT, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  });
  const corpo = (await resposta.json().catch(() => ({}))) as { data?: T; errors?: Array<{ message: string }> };
  // Card apagado ou sem permissão volta como null com um erro ao lado: o resto da consulta vale.
  if (!resposta.ok || !corpo.data) {
    throw new Error(`Pipefy respondeu ${resposta.status}: ${corpo.errors?.map((erro) => erro.message).join("; ") ?? "sem dados"}`);
  }
  return corpo.data;
}

function emLotes<T>(itens: T[], tamanho: number): T[][] {
  const lotes: T[][] = [];
  for (let i = 0; i < itens.length; i += tamanho) lotes.push(itens.slice(i, i + tamanho));
  return lotes;
}

const idSeguro = (id: string) => /^\d+$/.test(id);

// Registro da empresa de cada card ("[New] Informar a empresa (BR NET)" → array_value). null: o card não
// tem o campo preenchido ou não existe mais.
export async function registroDaEmpresaDosCards(cardIds: string[]): Promise<Map<string, string | null>> {
  const resultado = new Map<string, string | null>();
  for (const lote of emLotes(cardIds.filter(idSeguro), 25)) {
    const consulta = lote.map((id, i) => `c${i}: card(id: "${id}") { fields { field { id } array_value } }`).join("\n");
    const dados = await graphql<Record<string, { fields: Array<{ field: { id: string }; array_value: string[] | null }> } | null>>(`{ ${consulta} }`);
    lote.forEach((id, i) => {
      const campo = dados[`c${i}`]?.fields.find((item) => item.field.id === CAMPO_EMPRESA);
      resultado.set(id, campo?.array_value?.[0] ?? null);
    });
  }
  return resultado;
}

export type RegistroBrNet = {
  group_id: string | null;
  group_name: string | null;
  empresa_id: string | null;
  empresa_name: string | null;
  cnpj: string | null;
};

// Registros da tabela "DB - BR NET" pelos ids.
export async function registrosBrNet(recordIds: string[]): Promise<Map<string, RegistroBrNet>> {
  const resultado = new Map<string, RegistroBrNet>();
  for (const lote of emLotes(recordIds.filter(idSeguro), 50)) {
    const consulta = lote.map((id, i) => `r${i}: table_record(id: "${id}") { record_fields { field { id } value } }`).join("\n");
    const dados = await graphql<Record<string, { record_fields: Array<{ field: { id: string }; value: string | null }> } | null>>(`{ ${consulta} }`);
    lote.forEach((id, i) => {
      const campos = Object.fromEntries((dados[`r${i}`]?.record_fields ?? []).map((item) => [item.field.id, item.value?.trim() || null]));
      resultado.set(id, {
        group_id: campos.group_id ?? null,
        group_name: campos.group_name ?? null,
        empresa_id: campos.empresa_id ?? null,
        empresa_name: campos.empresa_name ?? null,
        cnpj: campos.cnpj ?? null,
      });
    });
  }
  return resultado;
}
