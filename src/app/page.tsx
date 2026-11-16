import type { Metadata } from "next";

import { redirect } from "next/navigation";

import { auth } from "@/auth";
import ClientePageClient from "@/src/app/cliente-page-client";
import { acessoDe, pode } from "@/src/lib/acesso";

export const metadata: Metadata = {
  title: "Acompanhamento NR-01 | BR MED",
};

type PageProps = {
  searchParams: Promise<{ grupo?: string | string[]; protocolo?: string | string[]; visao?: string | string[]; aba?: string | string[] }>;
};

// MVP do painel do cliente. Por enquanto exige a sessão interna e o grupo vem da
// URL (pré-visualização); com o login do BR NET (fase final da Jornada), o grupo sai da sessão.
export default async function ClientePage({ searchParams }: PageProps) {
  const session = await auth();
  if (!session) redirect("/login");

  const params = await searchParams;
  const primeiro = (valor?: string | string[]) => (Array.isArray(valor) ? valor[0] : valor)?.trim() || undefined;
  const grupo = primeiro(params.grupo);
  // O operacional entra pelo painel dele e chega aqui em "ver como cliente", com o grupo na URL,
  // ou pelo seletor do topo (`?visao=cliente`), que abre a tela mesmo sem grupo.
  const operador = pode(await acessoDe(session.user?.email), "view");
  if (operador && !grupo && primeiro(params.visao) !== "cliente") redirect("/operacional");
  // Login mostrado no topo: a parte do e-mail antes do @.
  const usuario = session.user?.email?.split("@")[0];
  return (
    <ClientePageClient
      initialGrupo={grupo}
      initialProtocolo={primeiro(params.protocolo)}
      // `?aba=participantes` abre a unidade direto na aba de participantes (menu do operacional).
      initialAba={primeiro(params.aba) === "participantes" ? "participantes" : undefined}
      usuario={usuario}
      operador={operador}
    />
  );
}
