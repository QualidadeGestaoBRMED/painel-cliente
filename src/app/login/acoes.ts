"use server";

import { AuthError } from "next-auth";

import { signIn } from "@/auth";
import { pedirCodigo } from "@/src/modulos/login/servidor";

export type Resultado = { ok: true } | { ok: false; erro: string };

// Pede (ou reenvia) o código. A resposta é a mesma com ou sem acesso: a tela não revela quem é cadastrado.
export async function pedirCodigoAction(email: string): Promise<Resultado> {
  try {
    await pedirCodigo(email);
    return { ok: true };
  } catch (erro) {
    console.error("[login] falha ao enviar o código", erro);
    return { ok: false, erro: "Não foi possível enviar o código agora. Tente de novo em alguns minutos." };
  }
}

// Confere o código e abre a sessão; quem chamou leva para o painel.
export async function entrarComCodigoAction(email: string, codigo: string): Promise<Resultado> {
  try {
    await signIn("codigo", { email, codigo, redirect: false });
    return { ok: true };
  } catch (erro) {
    if (erro instanceof AuthError) return { ok: false, erro: "Código inválido ou expirado. Confira o e-mail e tente de novo." };
    throw erro;
  }
}
