// Log estruturado: uma linha JSON por evento, com o que um coletor de logs precisa para filtrar (evento,
// IP, e-mail, request id). Sem server-only: o proxy também usa.
type Nivel = "info" | "warn" | "error";
export type DadosDoLog = Record<string, unknown>;

function serializarErro(erro: unknown) {
  if (!(erro instanceof Error)) return erro;
  return { nome: erro.name, mensagem: erro.message, ...(process.env.NODE_ENV === "production" ? {} : { pilha: erro.stack }) };
}

function escrever(nivel: Nivel, evento: string, dados: DadosDoLog = {}) {
  const { erro, ...resto } = dados;
  const linha = JSON.stringify({
    em: new Date().toISOString(),
    nivel,
    evento,
    ...resto,
    ...(erro === undefined ? {} : { erro: serializarErro(erro) }),
  });
  if (nivel === "error") console.error(linha);
  else if (nivel === "warn") console.warn(linha);
  else console.info(linha);
}

export const log = {
  info: (evento: string, dados?: DadosDoLog) => escrever("info", evento, dados),
  warn: (evento: string, dados?: DadosDoLog) => escrever("warn", evento, dados),
  error: (evento: string, dados?: DadosDoLog) => escrever("error", evento, dados),
};
