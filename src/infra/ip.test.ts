import { describe, expect, it } from "vitest";

import { ipDoCliente, normalizarIp } from "@/src/infra/ip";

const h = (valores: Record<string, string>) => new Headers(valores);

describe("ipDoCliente", () => {
  it("com um proxy, vale o último da lista: o que o cliente escreveu à esquerda não conta", () => {
    expect(ipDoCliente(h({ "x-forwarded-for": "1.1.1.1, 200.10.20.30" }), 1)).toBe("200.10.20.30");
  });

  it("com dois proxies, vale o penúltimo", () => {
    expect(ipDoCliente(h({ "x-forwarded-for": "6.6.6.6, 200.10.20.30, 10.0.0.2" }), 2)).toBe("200.10.20.30");
  });

  it("lista menor que o número de proxies cai no x-real-ip", () => {
    expect(ipDoCliente(h({ "x-forwarded-for": "10.0.0.2", "x-real-ip": "200.1.1.1" }), 2)).toBe("200.1.1.1");
  });

  it("sem proxy configurado, ignora os cabeçalhos", () => {
    expect(ipDoCliente(h({ "x-forwarded-for": "1.1.1.1", "x-real-ip": "2.2.2.2" }), 0)).toBe("desconhecido");
  });

  it("sem cabeçalho nenhum, desconhecido", () => {
    expect(ipDoCliente(h({}), 1)).toBe("desconhecido");
  });
});

describe("normalizarIp", () => {
  it.each([
    ["::ffff:10.0.0.1", "10.0.0.1"],
    ["10.0.0.1:443", "10.0.0.1"],
    ["[2001:DB8::1]:8080", "2001:db8::1"],
    ["2001:db8::1", "2001:db8::1"],
  ])("%s → %s", (entrada, saida) => expect(normalizarIp(entrada)).toBe(saida));
});
