import { describe, expect, it } from "vitest";

import { escoposParaGravar, identidade, perfilInterno, pode, podeGerirPerfil, podePersonalizarEscopos } from "@/src/modulos/acesso/perfis";

describe("perfis e escopos", () => {
  it("cada perfil vem com os escopos padrão", () => {
    const coordenador = identidade("coordenador_de_contas");
    const membro = identidade("membro_brmed");
    expect(pode(coordenador, "remover_clientes")).toBe(true);
    expect(pode(membro, "adicionar_clientes")).toBe(true);
    expect(pode(membro, "remover_clientes")).toBe(false);
    expect(pode(membro, "liberar_grupos")).toBe(false);
    expect(pode(identidade("membro_cliente"), "ver_paineis_dos_clientes")).toBe(false);
    expect(pode(identidade("super_admin"), "gerir_regras")).toBe(true);
  });

  it("coordenador cadastra membros, não coordenadores; membro não cadastra ninguém", () => {
    expect(podeGerirPerfil(identidade("coordenador_de_contas"), "membro_brmed")).toBe(true);
    expect(podeGerirPerfil(identidade("coordenador_de_contas"), "coordenador_de_contas")).toBe(false);
    expect(podeGerirPerfil(identidade("membro_brmed"), "membro_brmed")).toBe(false);
    expect(podeGerirPerfil(identidade("super_admin"), "coordenador_de_contas")).toBe(true);
  });

  it("escopos personalizados trocam os do perfil, sem nunca dar as regras do sistema", () => {
    const membro = identidade("membro_brmed", ["ver_auditoria", "remover_clientes", "gerir_regras", "inventado"]);
    expect(membro.permissoes).toEqual(["ver_auditoria", "remover_clientes"]);
    // Cliente não tem escopo personalizado.
    expect(identidade("ponto_focal_cliente", ["ver_auditoria"]).permissoes).toEqual([]);
  });

  it("grava null quando os escopos pedidos são os do perfil", () => {
    expect(escoposParaGravar("membro_brmed", ["adicionar_clientes", "ver_auditoria", "ver_paineis_dos_clientes"])).toBeNull();
    expect(escoposParaGravar("membro_brmed", ["ver_auditoria", "gerir_regras"])).toEqual(["ver_auditoria"]);
  });

  it("só o super admin personaliza escopos; a área administrativa é da equipe BR MED", () => {
    expect(podePersonalizarEscopos(identidade("super_admin"))).toBe(true);
    expect(podePersonalizarEscopos(identidade("coordenador_de_contas"))).toBe(false);
    expect([perfilInterno("membro_brmed"), perfilInterno("ponto_focal_cliente")]).toEqual([true, false]);
  });
});
