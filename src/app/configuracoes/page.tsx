import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import ConfiguracoesClient from "@/src/app/configuracoes/configuracoes-client";
import { acessoDe } from "@/src/lib/acesso";

export const metadata: Metadata = {
  title: "Configurações | BR MED",
};

// Só o superadmin (`ALLOWED_EMAILS_NR_01` da Jornada); o operacional volta para o painel dele.
export default async function ConfiguracoesPage() {
  const session = await auth();
  if (!session) redirect("/login");
  const acesso = await acessoDe(session.user?.email);
  if (acesso.papel !== "superadmin") redirect(acesso.papel === "operacional" ? "/operacional" : "/");
  return <ConfiguracoesClient usuario={session.user?.email?.split("@")[0]} />;
}
