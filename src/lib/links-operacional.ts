// Endereços de uma demanda e de uma solicitação no painel operacional: abrem a página já com o card
// (ou a solicitação) em foco, para rastrear e compartilhar.
export function linkDaDemanda(id: string) {
  return `/operacional/demandas/${id}`;
}

export function linkDaSolicitacao(id: string) {
  return `/operacional/solicitacoes/${id}`;
}
