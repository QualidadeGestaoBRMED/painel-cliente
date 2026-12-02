import { NextResponse } from "next/server";

import { listarGrupos } from "@/src/modulos/acesso/repositorio";
import { painelDoGrupo } from "@/src/modulos/painel/servidor";
import { comPermissao } from "@/src/modulos/acesso/rotas";

// Nomes das unidades do grupo no snapshot, para escolher as que um e-mail vê. A mesma empresa pode
// ter mais de uma demanda (um card raiz cada): aparece uma vez só.
export const GET = comPermissao("gerir_grupos_e_acessos", async (req) => {
  const grupoId = new URL(req.url).searchParams.get("grupoId")?.trim();
  const grupo = (await listarGrupos()).find((item) => item.grupoId === grupoId);
  if (!grupo) return NextResponse.json({ error: "Grupo não cadastrado." }, { status: 404 });
  const painel = await painelDoGrupo(grupo.grupoNome, grupo.grupoId);
  const nomes = [...new Set(painel.unidades.map((unidade) => unidade.nome))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  return NextResponse.json({ unidades: nomes });
});
