import "server-only";

import nodemailer, { type Transporter } from "nodemailer";

import { NOMES, env } from "@/src/config";
import { MANDRILL_API, conferirRespostaMandrill, pedidoMandrill, type Mensagem } from "@/src/infra/email-mandrill";

export type { Mensagem };

// Provedor de e-mail: Mandrill em produção, SMTP em dev. EMAIL_PROVIDER (mandrill | smtp) força um deles,
// por exemplo para testar o Mandrill num staging que roda `next dev`. No SMTP sem SMTP_SERVER, fora de
// produção, a mensagem só vai para o log do servidor.
export type Provedor = "mandrill" | "smtp";

export function provedorDeEmail(): Provedor {
  const escolhido = env.emailProvedor();
  if (escolhido === "mandrill" || escolhido === "smtp") return escolhido;
  return env.emProducao() ? "mandrill" : "smtp";
}

// "Nome <email>" a partir de EMAIL_REMETENTE e NOME_REMETENTE (o nome é opcional).
function remetente(): string {
  const email = env.emailRemetente();
  if (!email) throw new Error(`Configure ${NOMES.emailRemetente}.`);
  const nome = env.nomeRemetente();
  return nome ? `${nome} <${email}>` : email;
}

async function viaMandrill(mensagem: Mensagem): Promise<void> {
  const chave = env.mandrillChave();
  if (!chave) throw new Error(`Configure ${NOMES.mandrillChave}.`);
  // MANDRILL_URL pode vir como a base da API (…/api/1.0) ou já com o caminho do envio.
  const base = env.mandrillUrl() || MANDRILL_API;
  const url = base.endsWith("/messages/send.json") || base.endsWith("/messages/send") ? base : `${base}/messages/send.json`;
  const resposta = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(pedidoMandrill(chave, remetente(), mensagem)),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  conferirRespostaMandrill(resposta.status, await resposta.json().catch(() => null));
}

declare global {
  var __painelSmtp: Transporter | undefined;
}

async function viaSmtp(mensagem: Mensagem): Promise<void> {
  const host = env.smtpHost();
  if (!host) {
    if (env.emProducao()) throw new Error(`Configure ${NOMES.smtpHost} para enviar e-mails por SMTP.`);
    console.info(`[email] sem ${NOMES.smtpHost}, não enviado. Para ${mensagem.para}: ${mensagem.assunto}\n${mensagem.texto}`);
    return;
  }
  if (!globalThis.__painelSmtp) {
    const porta = env.smtpPorta();
    const senha = env.smtpSenha();
    globalThis.__painelSmtp = nodemailer.createTransport({
      host,
      port: porta,
      secure: porta === 465,
      // Login com o próprio e-mail do remetente (como no COPSOQ); sem senha, SMTP sem autenticação.
      auth: senha ? { user: env.emailRemetente(), pass: senha } : undefined,
    });
  }
  await globalThis.__painelSmtp.sendMail({
    from: remetente(),
    to: mensagem.para,
    subject: mensagem.assunto,
    text: mensagem.texto,
    html: mensagem.html,
    attachments: mensagem.imagens?.map((img) => ({
      filename: `${img.cid}.png`,
      content: Buffer.from(img.base64, "base64"),
      contentType: img.tipo,
      cid: img.cid,
    })),
  });
}

export async function enviarEmail(mensagem: Mensagem): Promise<void> {
  return provedorDeEmail() === "mandrill" ? viaMandrill(mensagem) : viaSmtp(mensagem);
}
