import type { Metadata } from "next";

import { EntradaOperacional } from "@/src/app/operacional/entrada";

export const metadata: Metadata = {
  title: "Operacional NR-01 | BR MED",
};

type PageProps = {
  searchParams: Promise<{ fila?: string | string[] }>;
};

// `?fila=1` abre direto a fila de solicitações (volta de uma solicitação criada pelo suporte).
export default async function OperacionalPage({ searchParams }: PageProps) {
  const { fila } = await searchParams;
  return <EntradaOperacional fila={fila === "1"} />;
}
