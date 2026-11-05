import { redirect } from "next/navigation";

import { auth } from "@/auth";
import OperacionalPageClient from "@/src/app/operacional/operacional-page-client";
import { isNr1Operator } from "@/src/lib/nr1-access";

// Painel da equipe BR MED, com o que deve abrir em foco: a fila (`?fila=1`), uma demanda
// (`/operacional/demandas/<id>`) ou uma solicitação (`/operacional/solicitacoes/<id>`).
// Só para quem está em `ALLOWED_EMAILS_NR_01`; o resto do domínio vê apenas a visão do cliente.
export async function EntradaOperacional({ fila = false, demanda, solicitacao }: { fila?: boolean; demanda?: string; solicitacao?: string }) {
  const session = await auth();
  if (!session) redirect("/login");
  if (!isNr1Operator(session.user?.email)) redirect("/");
  return (
    <OperacionalPageClient
      usuario={session.user?.email?.split("@")[0]}
      filaAberta={fila || Boolean(solicitacao)}
      demandaInicial={demanda}
      solicitacaoInicial={solicitacao}
    />
  );
}
