import type { Metadata } from "next";

import { redirect } from "next/navigation";

import { auth } from "@/auth";
import SolicitarPageClient from "@/src/app/solicitar/solicitar-page-client";
import { acessoDe, pode } from "@/src/lib/acesso";

export const metadata: Metadata = {
  title: "Solicitar avaliação | BR MED",
};

type PageProps = {
  searchParams: Promise<{ grupo?: string | string[]; nome?: string | string[]; origem?: string | string[] }>;
};

export default async function SolicitarPage({ searchParams }: PageProps) {
  const session = await auth();
  if (!session) redirect("/login");

  const params = await searchParams;
  const primeiro = (valor?: string | string[]) => (Array.isArray(valor) ? valor[0] : valor)?.trim() || null;
  const usuario = session.user?.email?.split("@")[0];
  // O suporte abre a solicitação em nome do cliente, a partir do painel operacional.
  const operacional = primeiro(params.origem) === "operacional" && pode(await acessoDe(session.user?.email), "requests");
  return (
    <SolicitarPageClient
      grupo={primeiro(params.grupo)}
      nomeGrupo={operacional ? primeiro(params.nome) : null}
      operacional={operacional}
      usuario={usuario}
    />
  );
}
