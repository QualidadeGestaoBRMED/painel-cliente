"use server";

import { AuthError } from "next-auth";

import { signIn } from "@/auth";
import { log } from "@/src/infra/log";
import { limitar, type Limite } from "@/src/infra/limite";
import { contextoAtual, type ContextoDaRequisicao } from "@/src/infra/requisicao";
import { registrarEvento } from "@/src/infra/trilha";
import { normalizarEmail } from "@/src/modulos/login/dominio";
import { pedirCodigo } from "@/src/modulos/login/servidor";

export type Resultado = { ok: true } | { ok: false; erro: string };

// Por IP, além dos limites por e-mail do próprio código: barra quem varre muitos e-mails (pedidos) ou
// tenta adivinhar códigos trocando de e-mail (tentativas). Folgado o bastante para uma empresa inteira
// atrás do mesmo IP.
const PEDIDOS_POR_IP: Limite = { janelaMs: 60 * 60_000, max: 30 };
const TENTATIVAS_POR_IP: Limite = { janelaMs: 15 * 60_000, max: 30 };

async function dentroDoLimite(tipo: string, limite: Limite, email: string, ctx: ContextoDaRequisicao): Promise<Resultado | null> {
  const resultado = await limitar(`login:${tipo}:ip:${ctx.ip}`, limite);
  if (resultado.permitido) return null;
  await registrarEvento({ acao: "login.limite_excedido", email, detalhes: { tipo, tenteEmSegundos: resultado.tenteEmSegundos } }, ctx);
  const minutos = Math.ceil(resultado.tenteEmSegundos / 60);
  return { ok: false, erro: `Muitas tentativas a partir desta rede. Tente de novo em ${minutos} minuto${minutos > 1 ? "s" : ""}.` };
}

// Pede (ou reenvia) o código. A resposta é a mesma com ou sem acesso: a tela não revela quem é cadastrado.
export async function pedirCodigoAction(emailInformado: string): Promise<Resultado> {
  const ctx = await contextoAtual();
  const email = normalizarEmail(emailInformado);
  try {
    const barrado = await dentroDoLimite("pedido", PEDIDOS_POR_IP, email, ctx);
    if (barrado) return barrado;
    const resultado = await pedirCodigo(email);
    await registrarEvento({ acao: "login.codigo_pedido", email, detalhes: { resultado } }, ctx);
    return { ok: true };
  } catch (erro) {
    log.error("login.falha_ao_enviar_codigo", { email, erro, ...ctx });
    return { ok: false, erro: "Não foi possível enviar o código agora. Tente de novo em alguns minutos." };
  }
}

// Confere o código e abre a sessão; quem chamou leva para o painel.
export async function entrarComCodigoAction(emailInformado: string, codigo: string): Promise<Resultado> {
  const ctx = await contextoAtual();
  const email = normalizarEmail(emailInformado);
  const barrado = await dentroDoLimite("tentativa", TENTATIVAS_POR_IP, email, ctx);
  if (barrado) return barrado;
  try {
    await signIn("codigo", { email, codigo, redirect: false });
    return { ok: true };
  } catch (erro) {
    if (erro instanceof AuthError) {
      await registrarEvento({ acao: "login.codigo_recusado", email }, ctx);
      return { ok: false, erro: "Código inválido ou expirado. Confira o e-mail e tente de novo." };
    }
    throw erro;
  }
}
