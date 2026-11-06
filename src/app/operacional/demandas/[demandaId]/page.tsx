import type { Metadata } from "next";

import { EntradaOperacional } from "@/src/app/operacional/entrada";

export const metadata: Metadata = {
  title: "Demanda · Operacional NR-01 | BR MED",
};

// Link de um card: abre o painel com a demanda em foco (linha aberta na matriz, card no kanban).
export default async function DemandaPage({ params }: { params: Promise<{ demandaId: string }> }) {
  const { demandaId } = await params;
  return <EntradaOperacional demanda={demandaId} />;
}
