import { describe, expect, it } from "vitest";

import { REGRAS_PADRAO, regrasCom, validarRegra } from "@/src/modulos/regras/dominio";

describe("regras do sistema", () => {
  it("valida e normaliza o que pode ser gravado", () => {
    expect(validarRegra("janelaDoSinoDias", "15")).toEqual({ chave: "janelaDoSinoDias", valor: 15 });
    expect(validarRegra("janelaDoSinoDias", 0)).toBeNull();
    expect(validarRegra("emailsDeTeste", [" A@B.com ", "a@b.com"])).toEqual({ chave: "emailsDeTeste", valor: ["a@b.com"] });
    expect(validarRegra("emailsDeTeste", ["não é e-mail"])).toBeNull();
    expect(validarRegra("inexistente", 1)).toBeNull();
  });

  it("o que foi salvo vale por cima do padrão; valor inválido salvo é ignorado", () => {
    expect(regrasCom({ janelaDoSinoDias: 7, visitaEmAbertoAlertaDias: "x" })).toEqual({ ...REGRAS_PADRAO, janelaDoSinoDias: 7 });
  });
});
