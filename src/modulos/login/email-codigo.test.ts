import { describe, expect, it } from "vitest";

import { pedidoMandrill } from "@/src/infra/email-mandrill";
import { LOGO_CID, emailDoCodigo } from "@/src/modulos/login/email-codigo";

describe("emailDoCodigo", () => {
  const mensagem = emailDoCodigo("rh@cliente.com.br", "482913");

  it("põe o código no assunto, no texto e, separado por espaço fino, no HTML", () => {
    expect(mensagem.assunto).toContain("482913");
    expect(mensagem.texto).toContain("482913");
    expect(mensagem.html).toContain("4&#8202;8&#8202;2&#8202;9&#8202;1&#8202;3");
  });

  it("cita o logo por CID e o leva como imagem embutida", () => {
    expect(mensagem.html).toContain(`src="cid:${LOGO_CID}"`);
    expect(mensagem.html).not.toContain("data:image");
    expect(mensagem.imagens).toEqual([expect.objectContaining({ cid: LOGO_CID, tipo: "image/png" })]);
    expect(Buffer.from(mensagem.imagens![0].base64, "base64").subarray(1, 4).toString()).toBe("PNG");
  });

  it("vai ao Mandrill em images, com o cid como nome", () => {
    const pedido = pedidoMandrill("chave", "BR MED <x@grupobrmed.com.br>", mensagem);
    expect(pedido.message.images).toEqual([{ type: "image/png", name: LOGO_CID, content: mensagem.imagens![0].base64 }]);
  });
});
