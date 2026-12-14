import "server-only";

import { db } from "@/src/infra/db";
import {
  chaveDaFuncionalidade,
  matrizCom,
  type Funcionalidade,
  type MatrizDeFuncionalidades,
} from "@/src/modulos/acesso/funcionalidades";
import type { PerfilDoCliente } from "@/src/modulos/acesso/perfis";
import { CHAVE_GRAVADA, chaveDoCodigo, regrasCom, type Regras } from "@/src/modulos/regras/dominio";

export type RegraSalva = { chave: string; atualizadoPor: string; atualizadoEm: string };

const VALIDADE_MS = 60_000;
let emCache: { em: number; leitura: Promise<Record<string, unknown>> } | null = null;

// A tabela settings inteira (chave gravada → valor). Fica 1 minuto em memória: é lida em toda montagem
// de painel.
function gravadas(): Promise<Record<string, unknown>> {
  if (emCache && Date.now() - emCache.em < VALIDADE_MS) return emCache.leitura;
  const leitura = db()
    .query<{ key: string; value: unknown }>("select key, value from settings")
    .then((resultado) => Object.fromEntries(resultado.rows.map((linha) => [linha.key, linha.value])));
  leitura.catch(() => {
    emCache = null;
  });
  emCache = { em: Date.now(), leitura };
  return leitura;
}

// Regras em vigor (salvas por cima dos padrões).
export async function regras(): Promise<Regras> {
  return regrasCom(Object.fromEntries(Object.entries(await gravadas()).map(([chave, valor]) => [chaveDoCodigo(chave), valor])));
}

// O que cada perfil do cliente vê (salvo por cima do padrão).
export async function matrizDeFuncionalidades(): Promise<MatrizDeFuncionalidades> {
  return matrizCom(await gravadas());
}

export async function alteracoesDasRegras(): Promise<RegraSalva[]> {
  const { rows } = await db().query<{ key: string; updated_by: string; updated_at: Date }>("select key, updated_by, updated_at from settings");
  return rows.map((linha) => ({ chave: chaveDoCodigo(linha.key), atualizadoPor: linha.updated_by, atualizadoEm: linha.updated_at.toISOString() }));
}

export async function salvarFuncionalidade(id: Funcionalidade, perfil: PerfilDoCliente, ligada: boolean, por: string) {
  await gravar(chaveDaFuncionalidade(id, perfil), ligada, por);
}

export async function salvarRegra(chave: keyof Regras, valor: unknown, por: string) {
  await gravar(CHAVE_GRAVADA[chave], valor, por);
}

async function gravar(chave: string, valor: unknown, por: string) {
  await db().query(
    `insert into settings (key, value, updated_by) values ($1, $2::jsonb, $3)
     on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now()`,
    [chave, JSON.stringify(valor), por],
  );
  emCache = null;
}
