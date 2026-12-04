import "server-only";

import { db } from "@/src/infra/db";
import { enviarEmail } from "@/src/infra/email";
import { identidadeDe } from "@/src/modulos/acesso/servidor";
import { emailDoCodigo } from "@/src/modulos/login/email-codigo";
import {
  CODIGO_VALE_MS,
  TENTATIVAS_POR_CODIGO,
  codigoValido,
  decidirEnvio,
  emailValido,
  gerarCodigo,
  hashDoCodigo,
  mesmoHash,
  normalizarEmail,
} from "@/src/modulos/login/dominio";
import { NOMES, env } from "@/src/config";

// Login por código (tabela login_codes, migrations/0009). Só os perfis de cliente entram assim; a equipe
// BR MED continua com o Google. Quem pede o código recebe sempre a mesma resposta, com ou sem acesso,
// para a tela não revelar quais e-mails estão cadastrados.

function segredo(): string {
  const valor = env.authSecret();
  if (!valor) throw new Error(`Configure ${NOMES.authSecret}.`);
  return valor;
}

export async function podeEntrarPorCodigo(email: string): Promise<boolean> {
  const perfil = (await identidadeDe(email))?.perfil;
  return perfil === "client_focal_point" || perfil === "client_member";
}

type LinhaEnvio = { sent_at: Date; window_started_at: Date; send_count: number };

// O que aconteceu com o pedido, para a trilha de auditoria; a tela recebe sempre a mesma resposta.
export type ResultadoDoPedido = "enviado" | "sem_acesso" | "aguardar";

export async function pedirCodigo(emailInformado: string): Promise<ResultadoDoPedido> {
  const email = normalizarEmail(emailInformado);
  if (!emailValido(email) || !(await podeEntrarPorCodigo(email))) return "sem_acesso";

  const agora = new Date();
  const { rows } = await db().query<LinhaEnvio>("select sent_at, window_started_at, send_count from login_codes where email = $1", [email]);
  const anterior = rows[0] ? { enviadoEm: rows[0].sent_at, janelaDesde: rows[0].window_started_at, enviosNaJanela: rows[0].send_count } : null;
  const decisao = decidirEnvio(anterior, agora);
  if (!decisao.pode) return "aguardar";

  const codigo = gerarCodigo();
  await db().query(
    `insert into login_codes (email, code_hash, expires_at, attempts, sent_at, window_started_at, send_count)
     values ($1, $2, $3, 0, $4, $5, $6)
     on conflict (email) do update set code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0,
       sent_at = excluded.sent_at, window_started_at = excluded.window_started_at, send_count = excluded.send_count`,
    [email, hashDoCodigo(segredo(), email, codigo), new Date(agora.getTime() + CODIGO_VALE_MS), agora, decisao.janelaDesde, decisao.enviosNaJanela],
  );
  await enviarEmail(emailDoCodigo(email, codigo));
  return "enviado";
}

// Confere o código e o consome. Cada tentativa conta antes da comparação; no limite, ou depois de
// vencido, o código deixa de valer. O delete com o hash garante que o mesmo código não entra duas vezes.
export async function validarCodigo(emailInformado: string, codigoInformado: string): Promise<string | null> {
  const email = normalizarEmail(emailInformado);
  const codigo = codigoInformado.replace(/\D/g, "");
  if (!emailValido(email) || !codigoValido(codigo)) return null;

  const { rows } = await db().query<{ code_hash: string }>(
    `update login_codes set attempts = attempts + 1
      where email = $1 and expires_at > now() and attempts < $2
      returning code_hash`,
    [email, TENTATIVAS_POR_CODIGO],
  );
  const gravado = rows[0]?.code_hash;
  const informado = hashDoCodigo(segredo(), email, codigo);
  if (!gravado || !mesmoHash(gravado, informado)) return null;

  const consumido = await db().query("delete from login_codes where email = $1 and code_hash = $2", [email, gravado]);
  if (consumido.rowCount !== 1) return null;
  return (await podeEntrarPorCodigo(email)) ? email : null;
}
