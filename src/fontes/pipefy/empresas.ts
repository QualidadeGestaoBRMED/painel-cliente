import "server-only";

import { db } from "@/src/infra/db";
import { CAMPO_EMPRESA, registroDaEmpresaDosCards, registrosBrNet, type RegistroBrNet } from "@/src/fontes/pipefy/api";
import type { EmpresaBrNet } from "@/src/fontes/pipefy/tipos";

// Empresa do BR NET de cada card, guardada no banco (migrations/0003). O card é relido no Pipefy uma
// vez por dia (o campo pode ser corrigido) e o registro da tabela, uma vez por semana.
const CARD_VALE_MS = 24 * 3_600_000;
const REGISTRO_VALE_MS = 7 * 24 * 3_600_000;

type Linha = {
  card_id: string;
  card_lido_em: Date;
  record_id: string | null;
  group_id: string | null;
  group_name: string | null;
  empresa_id: string | null;
  empresa_name: string | null;
  cnpj: string | null;
  registro_lido_em: Date | null;
};

async function lerDoBanco(cardIds: string[]): Promise<Linha[]> {
  const { rows } = await db().query<Linha>(
    `select c.card_id, c.lido_em as card_lido_em, c.record_id, e.group_id, e.group_name, e.empresa_id, e.empresa_name, e.cnpj,
            e.lido_em as registro_lido_em
       from painel_cliente_cards_empresa c left join painel_cliente_empresas e on e.record_id = c.record_id
      where c.card_id = any($1::text[])`,
    [cardIds],
  );
  return rows;
}

// Registro da empresa pelo array_value guardado no snapshot, para os cards em que o sync já o gravou
// (campo presente com a chave array_value). Os demais ficam de fora e vão à API.
async function registroNoSnapshot(cardIds: string[]): Promise<Map<string, string | null>> {
  const { rows } = await db().query<{ card_id: string; record_id: string | null }>(
    `select c.card_id, f->'array_value'->>0 as record_id
       from dashboard_pipefy_cards c, jsonb_array_elements(c.fields_json) f
      where c.card_id = any($1::text[]) and f->'field'->>'id' = $2 and f ? 'array_value'`,
    [cardIds, CAMPO_EMPRESA],
  );
  return new Map(rows.map((linha) => [linha.card_id, linha.record_id]));
}

async function atualizar(cardIds: string[], agora: number) {
  const linhas = new Map((await lerDoBanco(cardIds)).map((linha) => [linha.card_id, linha]));
  const cardsVelhos = cardIds.filter((id) => {
    const linha = linhas.get(id);
    return !linha || agora - linha.card_lido_em.getTime() > CARD_VALE_MS;
  });
  if (cardsVelhos.length > 0) {
    // O sync deste projeto já grava o array_value do campo no snapshot: aí não precisa da API.
    const doSnapshot = await registroNoSnapshot(cardsVelhos);
    const registros = new Map([...doSnapshot, ...(await registroDaEmpresaDosCards(cardsVelhos.filter((id) => !doSnapshot.has(id))))]);
    await db().query(
      `insert into painel_cliente_cards_empresa (card_id, record_id)
       select * from unnest($1::text[], $2::text[])
       on conflict (card_id) do update set record_id = excluded.record_id, lido_em = now()`,
      [[...registros.keys()], [...registros.values()]],
    );
  }
  const atualizadas = await lerDoBanco(cardIds);
  const registrosVelhos = [
    ...new Set(
      atualizadas
        .filter((linha) => linha.record_id && (!linha.registro_lido_em || agora - linha.registro_lido_em.getTime() > REGISTRO_VALE_MS))
        .map((linha) => linha.record_id as string),
    ),
  ];
  if (registrosVelhos.length > 0) {
    const registros = await registrosBrNet(registrosVelhos);
    const ids = [...registros.keys()];
    const valores = (campo: keyof RegistroBrNet) => ids.map((id) => registros.get(id)?.[campo] ?? null);
    await db().query(
      `insert into painel_cliente_empresas (record_id, group_id, group_name, empresa_id, empresa_name, cnpj)
       select * from unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[])
       on conflict (record_id) do update set group_id = excluded.group_id, group_name = excluded.group_name,
         empresa_id = excluded.empresa_id, empresa_name = excluded.empresa_name, cnpj = excluded.cnpj, lido_em = now()`,
      [ids, valores("group_id"), valores("group_name"), valores("empresa_id"), valores("empresa_name"), valores("cnpj")],
    );
  }
}

// Requisições simultâneas esperam a mesma atualização em vez de consultar o Pipefy duas vezes.
let atualizando: Promise<void> | null = null;

// Empresa de cada card (null: campo vazio no Pipefy). Consulta o Pipefy só para o que falta ou venceu.
export async function empresasDosCards(cardIds: string[], agora = Date.now()): Promise<Map<string, EmpresaBrNet | null>> {
  const ids = [...new Set(cardIds)];
  if (ids.length === 0) return new Map();
  while (atualizando) await atualizando.catch(() => undefined);
  atualizando = atualizar(ids, agora).finally(() => {
    atualizando = null;
  });
  await atualizando;
  return new Map(
    (await lerDoBanco(ids)).map((linha) => [
      linha.card_id,
      linha.record_id
        ? {
            recordId: linha.record_id,
            grupoId: linha.group_id,
            grupoNome: linha.group_name,
            empresaId: linha.empresa_id,
            empresaNome: linha.empresa_name,
            cnpj: linha.cnpj,
          }
        : null,
    ]),
  );
}
