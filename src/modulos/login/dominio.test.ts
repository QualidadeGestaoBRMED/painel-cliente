import { describe, expect, it } from "vitest";

import { codigoValido, decidirEnvio, gerarCodigo, hashDoCodigo, mesmoHash } from "@/src/modulos/login/dominio";

describe("código de login", () => {
  it("tem sempre 6 dígitos", () => {
    for (let i = 0; i < 200; i++) expect(codigoValido(gerarCodigo())).toBe(true);
  });

  it("o hash depende do segredo, do e-mail (sem caixa) e do código", () => {
    const base = hashDoCodigo("s", "Ana@Cliente.com", "123456");
    expect(mesmoHash(base, hashDoCodigo("s", "ana@cliente.com ", "123456"))).toBe(true);
    expect(mesmoHash(base, hashDoCodigo("s", "ana@cliente.com", "123457"))).toBe(false);
    expect(mesmoHash(base, hashDoCodigo("outro", "ana@cliente.com", "123456"))).toBe(false);
    expect(mesmoHash(base, hashDoCodigo("s", "bia@cliente.com", "123456"))).toBe(false);
  });
});

describe("envio do código", () => {
  const t = (min: number) => new Date(Date.UTC(2026, 11, 4, 12, min));

  it("o primeiro envio abre a janela", () => {
    expect(decidirEnvio(null, t(0))).toEqual({ pode: true, janelaDesde: t(0), enviosNaJanela: 1 });
  });

  it("reenvio só depois de 1 minuto", () => {
    const anterior = { enviadoEm: t(0), janelaDesde: t(0), enviosNaJanela: 1 };
    expect(decidirEnvio(anterior, new Date(t(0).getTime() + 59_000))).toEqual({ pode: false, motivo: "aguarde" });
    expect(decidirEnvio(anterior, t(1))).toEqual({ pode: true, janelaDesde: t(0), enviosNaJanela: 2 });
  });

  it("no máximo 5 envios por hora; a janela recomeça depois", () => {
    const anterior = { enviadoEm: t(10), janelaDesde: t(0), enviosNaJanela: 5 };
    expect(decidirEnvio(anterior, t(20))).toEqual({ pode: false, motivo: "limite" });
    expect(decidirEnvio(anterior, t(60))).toEqual({ pode: true, janelaDesde: t(60), enviosNaJanela: 1 });
  });
});
