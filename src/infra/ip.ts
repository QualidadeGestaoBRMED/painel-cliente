// IP de quem fez a requisição, para auditoria e limite de tentativas. Sem server-only: o proxy também usa.
//
// O x-forwarded-for é uma lista que cada proxy estende à direita, e o próprio cliente pode escrever o
// que quiser à esquerda. Por isso ele é lido da direita: com N proxies confiáveis, o IP do cliente é o
// N-ésimo de trás para frente. Ler o primeiro da lista deixaria qualquer um forjar o IP e escapar do
// limite por IP.
export function ipDoCliente(cabecalhos: Headers, proxiesConfiaveis: number): string {
  if (proxiesConfiaveis > 0) {
    const cadeia = (cabecalhos.get("x-forwarded-for") ?? "")
      .split(",")
      .map((parte) => parte.trim())
      .filter(Boolean);
    if (cadeia.length >= proxiesConfiaveis) return normalizarIp(cadeia[cadeia.length - proxiesConfiaveis]);
    const real = cabecalhos.get("x-real-ip")?.trim();
    if (real) return normalizarIp(real);
  }
  return "desconhecido";
}

// "::ffff:10.0.0.1" (IPv4 dentro de IPv6) vira "10.0.0.1"; porta e colchetes saem.
export function normalizarIp(ip: string): string {
  let valor = ip.trim();
  const ipv6ComPorta = valor.match(/^\[([^\]]+)\](?::\d+)?$/);
  if (ipv6ComPorta) valor = ipv6ComPorta[1];
  else if (/^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(valor)) valor = valor.replace(/:\d+$/, "");
  return valor.replace(/^::ffff:(?=\d{1,3}(\.\d{1,3}){3}$)/i, "").toLowerCase() || "desconhecido";
}
