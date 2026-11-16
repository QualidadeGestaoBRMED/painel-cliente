import { redirect } from "next/navigation";

import { auth } from "@/auth";
import OperacionalPageClient from "@/src/app/operacional/operacional-page-client";
import { acessoDe, pode } from "@/src/lib/acesso";

// Painel da equipe BR MED, com o que deve abrir em foco: a fila (`?fila=1`), uma demanda
// (`/operacional/demandas/<id>`) ou uma solicitação (`/operacional/solicitacoes/<id>`).
// Para o superadmin e o operacional cadastrado; o resto do domínio vê apenas a visão do cliente.
export async function EntradaOperacional({ fila = false, demanda, solicitacao }: { fila?: boolean; demanda?: string; solicitacao?: string }) {
  const session = await auth();
  if (!session) redirect("/login");
  const acesso = await acessoDe(session.user?.email);
  if (!pode(acesso, "view")) redirect("/");
  return (
    <OperacionalPageClient
      acesso={acesso}
      usuario={session.user?.email?.split("@")[0]}
      filaAberta={fila || Boolean(solicitacao)}
      demandaInicial={demanda}
      solicitacaoInicial={solicitacao}
    />
  );
}
