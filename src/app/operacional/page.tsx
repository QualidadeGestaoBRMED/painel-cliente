import type { Metadata } from "next";

import { redirect } from "next/navigation";

import { auth } from "@/auth";
import OperacionalPageClient from "@/src/app/operacional/operacional-page-client";
import { isNr1Operator } from "@/src/lib/nr1-access";

export const metadata: Metadata = {
  title: "Operacional NR-01 | BR MED",
};

// Painel da equipe BR MED: todos os grupos na jornada e a fila de solicitações. Só para quem está
// em `ALLOWED_EMAILS_NR_01`; o resto do domínio continua vendo apenas a visão do cliente.
export default async function OperacionalPage() {
  const session = await auth();
  if (!session) redirect("/login");
  if (!isNr1Operator(session.user?.email)) redirect("/");
  return <OperacionalPageClient usuario={session.user?.email?.split("@")[0]} />;
}
