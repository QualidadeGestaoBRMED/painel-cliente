import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

// Regras do login por código. Tudo puro: o banco e o e-mail ficam em servidor.ts.
export const CODIGO_VALE_MS = 10 * 60_000;
export const TENTATIVAS_POR_CODIGO = 5;
export const REENVIO_APOS_MS = 60_000;
export const JANELA_DE_ENVIOS_MS = 60 * 60_000;
export const ENVIOS_POR_JANELA = 5;

export const normalizarEmail = (email: string) => email.trim().toLowerCase();
export const emailValido = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
export const codigoValido = (codigo: string) => /^\d{6}$/.test(codigo);

export function gerarCodigo(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

// HMAC com o AUTH_SECRET: sem o segredo, o hash gravado não serve para testar os 10^6 códigos.
export function hashDoCodigo(segredo: string, email: string, codigo: string): string {
  return createHmac("sha256", segredo).update(`${normalizarEmail(email)}:${codigo}`).digest("hex");
}

export function mesmoHash(a: string, b: string): boolean {
  const x = Buffer.from(a, "hex");
  const y = Buffer.from(b, "hex");
  return x.length === y.length && timingSafeEqual(x, y);
}

export type EnvioAnterior = { enviadoEm: Date; janelaDesde: Date; enviosNaJanela: number };
export type DecisaoDeEnvio = { pode: true; janelaDesde: Date; enviosNaJanela: number } | { pode: false; motivo: "aguarde" | "limite" };

// Reenvio só depois de 1 minuto e no máximo 5 envios por hora para o mesmo e-mail.
export function decidirEnvio(anterior: EnvioAnterior | null, agora: Date): DecisaoDeEnvio {
  if (!anterior) return { pode: true, janelaDesde: agora, enviosNaJanela: 1 };
  if (agora.getTime() - anterior.enviadoEm.getTime() < REENVIO_APOS_MS) return { pode: false, motivo: "aguarde" };
  if (agora.getTime() - anterior.janelaDesde.getTime() >= JANELA_DE_ENVIOS_MS) {
    return { pode: true, janelaDesde: agora, enviosNaJanela: 1 };
  }
  if (anterior.enviosNaJanela >= ENVIOS_POR_JANELA) return { pode: false, motivo: "limite" };
  return { pode: true, janelaDesde: anterior.janelaDesde, enviosNaJanela: anterior.enviosNaJanela + 1 };
}
