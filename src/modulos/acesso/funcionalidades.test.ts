import { describe, expect, it } from "vitest";

import {
  MATRIZ_PADRAO,
  chaveDaFuncionalidade,
  funcionalidadesDoPerfil,
  lerChaveDaFuncionalidade,
  matrizCom,
  validarFuncionalidade,
} from "@/src/modulos/acesso/funcionalidades";

describe("funcionalidades do cliente por perfil", () => {
  it("por padrão, Participantes é do Ponto focal e não do Membro", () => {
    expect(funcionalidadesDoPerfil(MATRIZ_PADRAO, "client_focal_point")).toEqual(["participantes"]);
    expect(funcionalidadesDoPerfil(MATRIZ_PADRAO, "client_member")).toEqual([]);
  });

  it("o que está gravado vale por cima do padrão; o resto de settings é ignorado", () => {
    const matriz = matrizCom({
      [chaveDaFuncionalidade("participantes", "client_member")]: true,
      [chaveDaFuncionalidade("participantes", "client_focal_point")]: false,
      bell_window_days: 30,
      "client_feature:inventada:client_member": true,
      "client_feature:participantes:super_admin": true,
    });
    expect(matriz.participantes).toEqual({ client_focal_point: false, client_member: true });
  });

  it("valor que não é booleano não muda nada", () => {
    expect(matrizCom({ [chaveDaFuncionalidade("participantes", "client_member")]: "true" })).toEqual(MATRIZ_PADRAO);
  });

  it("só grava funcionalidade e perfil de cliente conhecidos, com valor booleano", () => {
    expect(validarFuncionalidade("participantes", "client_member", true)).toEqual({ id: "participantes", perfil: "client_member", ligada: true });
    expect(validarFuncionalidade("participantes", "brmed_member", true)).toBeNull();
    expect(validarFuncionalidade("outra", "client_member", true)).toBeNull();
    expect(validarFuncionalidade("participantes", "client_member", 1)).toBeNull();
  });

  it("a chave gravada volta para funcionalidade e perfil", () => {
    expect(lerChaveDaFuncionalidade("client_feature:participantes:client_focal_point")).toEqual({ id: "participantes", perfil: "client_focal_point" });
    expect(lerChaveDaFuncionalidade("bell_window_days")).toBeNull();
  });
});
