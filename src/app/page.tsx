import type { Metadata } from "next";

import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { perfilInterno } from "@/src/modulos/acesso/perfis";
import { perfilDe } from "@/src/modulos/acesso/servidor";
import ClientePageClient from "@/src/modulos/painel/tela/painel-cliente";

export const metadata: Metadata = {
  title: "Acompanhamento NR-01 | BR MED",
};

type PageProps = {
  searchParams: Promise<{ grupo?: string | string[]; protocolo?: string | string[]; aba?: string | string[] }>;
};

// Painel do cliente. O que cada e-mail vê (grupos e unidades) é decidido no servidor, nas rotas
// /api; `?grupo=` só escolhe entre os grupos do próprio e-mail.
export default async function ClientePage({ searchParams }: PageProps) {
  const session = await auth();
  if (!session?.user?.email) redirect("/login");
  const perfil = await perfilDe(session.user.email);
  if (!perfil) redirect("/login?error=AccessDenied");

  const params = await searchParams;
  const primeiro = (valor?: string | string[]) => (Array.isArray(valor) ? valor[0] : valor)?.trim() || undefined;
  return (
    <ClientePageClient
      initialGrupo={primeiro(params.grupo)}
      initialProtocolo={primeiro(params.protocolo)}
      // `?aba=participantes` abre a unidade direto na aba de participantes.
      initialAba={primeiro(params.aba) === "participantes" ? "participantes" : undefined}
      // Login mostrado no topo: a parte do e-mail antes do @.
      usuario={session.user.email.split("@")[0]}
      // Super admin e customer têm o link para a área administrativa e veem todos os grupos cadastrados.
      admin={perfilInterno(perfil)}
    />
  );
}
