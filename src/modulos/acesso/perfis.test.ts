import { describe, expect, it } from "vitest";

import { escoposParaGravar, identidade, perfilInterno, pode, podeGerirPerfil, podePersonalizarEscopos } from "@/src/modulos/acesso/perfis";

describe("perfis e escopos", () => {
  it("cada perfil vem com os escopos padrão", () => {
    const coordenador = identidade("account_coordinator");
    const membro = identidade("brmed_member");
    expect(pode(coordenador, "remove_clients")).toBe(true);
    expect(pode(membro, "add_clients")).toBe(true);
    expect(pode(membro, "remove_clients")).toBe(false);
    expect(pode(membro, "release_groups")).toBe(false);
    expect(pode(identidade("client_member"), "view_client_panels")).toBe(false);
    expect(pode(identidade("super_admin"), "manage_settings")).toBe(true);
  });

  it("só o super admin cadastra a equipe BR MED, nem com escopo personalizado", () => {
    expect(podeGerirPerfil(identidade("account_coordinator"), "brmed_member")).toBe(false);
    expect(podeGerirPerfil(identidade("account_coordinator"), "account_coordinator")).toBe(false);
    expect(podeGerirPerfil(identidade("brmed_member"), "brmed_member")).toBe(false);
    expect(podeGerirPerfil(identidade("account_coordinator", ["manage_brmed_members", "add_clients"]), "brmed_member")).toBe(false);
    expect(podeGerirPerfil(identidade("super_admin"), "account_coordinator")).toBe(true);
  });

  it("escopos personalizados trocam os do perfil, sem nunca dar as regras do sistema nem a auditoria", () => {
    const membro = identidade("brmed_member", ["view_audit", "remove_clients", "manage_settings", "inventado"]);
    expect(membro.permissoes).toEqual(["remove_clients"]);
    // Cliente não tem escopo personalizado.
    expect(identidade("client_focal_point", ["view_audit"]).permissoes).toEqual([]);
  });

  it("grava null quando os escopos pedidos são os do perfil", () => {
    expect(escoposParaGravar("brmed_member", ["add_clients", "view_client_panels"])).toBeNull();
    expect(escoposParaGravar("brmed_member", ["remove_clients", "view_audit", "manage_settings"])).toEqual(["remove_clients"]);
  });

  it("só o super admin personaliza escopos; a área administrativa é da equipe BR MED", () => {
    expect(podePersonalizarEscopos(identidade("super_admin"))).toBe(true);
    expect(podePersonalizarEscopos(identidade("account_coordinator"))).toBe(false);
    expect([perfilInterno("brmed_member"), perfilInterno("client_focal_point")]).toEqual([true, false]);
  });
});
