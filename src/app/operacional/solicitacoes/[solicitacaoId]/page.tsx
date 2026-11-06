import type { Metadata } from "next";

import { EntradaOperacional } from "@/src/app/operacional/entrada";

export const metadata: Metadata = {
  title: "Solicitação · Operacional NR-01 | BR MED",
};

// Link de uma solicitação: abre a fila com ela em destaque, seja qual for o status.
export default async function SolicitacaoPage({ params }: { params: Promise<{ solicitacaoId: string }> }) {
  const { solicitacaoId } = await params;
  return <EntradaOperacional solicitacao={solicitacaoId} />;
}
