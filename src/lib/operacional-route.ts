import "server-only";

// Id de solicitação da Jornada (uuid). Barra o resto antes de montar a URL do back.
export function parseSolicitacaoId(value: string | null | undefined): string | null {
  const id = String(value ?? "").trim();
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) ? id : null;
}
