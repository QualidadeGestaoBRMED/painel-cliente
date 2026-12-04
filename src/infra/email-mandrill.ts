// Mandrill (API de envio da Mailchimp): montagem do pedido e leitura da resposta. Sem rede aqui, para
// testar; o envio fica em email.ts.
export const MANDRILL_API = "https://mandrillapp.com/api/1.0";

// Imagem embutida no corpo, citada no HTML como src="cid:<cid>".
export type Imagem = { cid: string; tipo: string; base64: string };

export type Mensagem = { para: string; assunto: string; texto: string; html: string; etiqueta?: string; imagens?: Imagem[] };

// "BR MED <nao-responda@grupobrmed.com.br>" ou só o endereço.
export function separarRemetente(remetente: string): { email: string; nome?: string } {
  const m = remetente.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  if (m) return { email: m[2].trim(), nome: m[1].trim() || undefined };
  return { email: remetente.trim() };
}

export function pedidoMandrill(chave: string, remetente: string, mensagem: Mensagem) {
  const de = separarRemetente(remetente);
  return {
    key: chave,
    message: {
      subject: mensagem.assunto,
      text: mensagem.texto,
      html: mensagem.html,
      from_email: de.email,
      ...(de.nome ? { from_name: de.nome } : {}),
      to: [{ email: mensagem.para, type: "to" }],
      // Sem rastreio: o código não pode ir para um link reescrito nem a abertura ser registrada.
      track_opens: false,
      track_clicks: false,
      ...(mensagem.etiqueta ? { tags: [mensagem.etiqueta] } : {}),
      ...(mensagem.imagens?.length
        ? { images: mensagem.imagens.map((img) => ({ type: img.tipo, name: img.cid, content: img.base64 })) }
        : {}),
    },
  };
}

type ResultadoMandrill = { email?: string; status?: string; reject_reason?: string | null };

// A API responde 200 com um item por destinatário; "rejected" e "invalid" são falha de envio.
export function conferirRespostaMandrill(status: number, corpo: unknown): void {
  if (status !== 200) {
    const msg = (corpo as { message?: string } | null)?.message ?? "sem detalhe";
    throw new Error(`Mandrill respondeu ${status}: ${msg}`);
  }
  const item = (Array.isArray(corpo) ? corpo[0] : null) as ResultadoMandrill | null;
  if (!item?.status) throw new Error("Mandrill respondeu sem o resultado do envio.");
  if (item.status === "rejected" || item.status === "invalid") {
    throw new Error(`Mandrill não enviou (${item.status}${item.reject_reason ? `: ${item.reject_reason}` : ""}).`);
  }
}
