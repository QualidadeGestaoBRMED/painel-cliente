import { describe, expect, it } from "vitest";

import { conferirRespostaMandrill, pedidoMandrill, separarRemetente } from "@/src/infra/email-mandrill";

describe("Mandrill", () => {
  it("separa nome e endereço do remetente", () => {
    expect(separarRemetente("BR MED <nao-responda@grupobrmed.com.br>")).toEqual({ email: "nao-responda@grupobrmed.com.br", nome: "BR MED" });
    expect(separarRemetente('"BR MED" <a@b.com>')).toEqual({ email: "a@b.com", nome: "BR MED" });
    expect(separarRemetente("a@b.com")).toEqual({ email: "a@b.com" });
  });

  it("monta o envio sem rastreio de abertura e de cliques", () => {
    const pedido = pedidoMandrill("chave", "BR MED <a@b.com>", { para: "c@d.com", assunto: "S", texto: "T", html: "<p>T</p>", etiqueta: "login" });
    expect(pedido).toEqual({
      key: "chave",
      message: {
        subject: "S",
        text: "T",
        html: "<p>T</p>",
        from_email: "a@b.com",
        from_name: "BR MED",
        to: [{ email: "c@d.com", type: "to" }],
        track_opens: false,
        track_clicks: false,
        tags: ["login"],
      },
    });
  });

  it("aceita sent/queued e recusa rejected, invalid e erro da API", () => {
    expect(() => conferirRespostaMandrill(200, [{ status: "sent" }])).not.toThrow();
    expect(() => conferirRespostaMandrill(200, [{ status: "queued" }])).not.toThrow();
    expect(() => conferirRespostaMandrill(200, [{ status: "rejected", reject_reason: "hard-bounce" }])).toThrow(/rejected: hard-bounce/);
    expect(() => conferirRespostaMandrill(200, [{ status: "invalid" }])).toThrow(/invalid/);
    expect(() => conferirRespostaMandrill(500, { message: "Invalid API key" })).toThrow(/500: Invalid API key/);
    expect(() => conferirRespostaMandrill(200, [])).toThrow(/sem o resultado/);
  });
});
