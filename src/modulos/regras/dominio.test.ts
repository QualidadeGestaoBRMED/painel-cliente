import { describe, expect, it } from "vitest";

import { CHAVE_GRAVADA, chaveDoCodigo, REGRAS_PADRAO, regrasCom, validarRegra } from "@/src/modulos/regras/dominio";

describe("regras do sistema", () => {
  it("valida e normaliza o que pode ser gravado", () => {
    expect(validarRegra("janelaDoSinoDias", "15")).toEqual({ chave: "janelaDoSinoDias", valor: 15 });
    expect(validarRegra("janelaDoSinoDias", 0)).toBeNull();
    expect(validarRegra("janelaDoSinoDias", "1.5")).toBeNull();
    // Regra que saiu do sistema (ainda gravada no banco) é ignorada.
    expect(validarRegra("emailsDeTeste", ["a@b.com"])).toBeNull();
    expect(validarRegra("inexistente", 1)).toBeNull();
  });

  it("o que foi salvo vale por cima do padrão; valor inválido salvo é ignorado", () => {
    expect(regrasCom({ janelaDoSinoDias: 7, visitaEmAbertoAlertaDias: "x" })).toEqual({ ...REGRAS_PADRAO, janelaDoSinoDias: 7 });
  });
});

describe("chave gravada das regras", () => {
  it("cada regra tem uma chave em inglês no banco, e a volta dá o nome do código", () => {
    expect(CHAVE_GRAVADA.janelaDoSinoDias).toBe("bell_window_days");
    expect(chaveDoCodigo("open_visit_alert_days")).toBe("visitaEmAbertoAlertaDias");
    expect(chaveDoCodigo("desconhecida")).toBe("desconhecida");
  });
});

