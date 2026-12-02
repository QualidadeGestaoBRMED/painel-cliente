import { describe, expect, it } from "vitest";

import { pode, perfilInterno } from "@/src/modulos/acesso/perfis";

describe("perfis", () => {
  it("super admin faz tudo; customer não mexe em usuários nem regras; client só vê o próprio painel", () => {
    expect(pode("super_admin", "gerir_regras")).toBe(true);
    expect(pode("customer", "ver_auditoria")).toBe(true);
    expect(pode("customer", "gerir_grupos_e_acessos")).toBe(true);
    expect(pode("customer", "gerir_usuarios")).toBe(false);
    expect(pode("member", "gerir_usuarios")).toBe(true);
    expect(pode("member", "gerir_regras")).toBe(false);
    expect(pode("client", "ver_todos_os_grupos")).toBe(false);
    expect(pode(null, "ver_auditoria")).toBe(false);
    expect([perfilInterno("member"), perfilInterno("customer"), perfilInterno("client")]).toEqual([true, true, false]);
  });
});
