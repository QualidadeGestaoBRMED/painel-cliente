import { NextResponse } from "next/server";

import { comPermissao } from "@/src/modulos/acesso/rotas";
import { listarGrupos } from "@/src/modulos/acesso/repositorio";
import { painelDoGrupo } from "@/src/modulos/painel/servidor";

export type EmpresaDoGrupo = { empresaId: string; nome: string; demandas: number };

// Empresas (empresa_id do BR NET) do grupo que aparecem no painel, para escolher as que um e-mail vê.
// Uma empresa com mais de uma demanda aparece uma vez só.
export const GET = comPermissao("gerir_grupos_e_acessos", async (req) => {
  const grupoId = new URL(req.url).searchParams.get("grupoId")?.trim();
  if (!(await listarGrupos()).some((item) => item.grupoId === grupoId) || !grupoId) {
    return NextResponse.json({ error: "Grupo não cadastrado." }, { status: 404 });
  }
  const empresas = new Map<string, EmpresaDoGrupo>();
  for (const unidade of (await painelDoGrupo(grupoId)).unidades) {
    if (!unidade.empresaId) continue;
    const atual = empresas.get(unidade.empresaId) ?? { empresaId: unidade.empresaId, nome: unidade.nome, demandas: 0 };
    atual.demandas += 1;
    empresas.set(unidade.empresaId, atual);
  }
  return NextResponse.json({ empresas: [...empresas.values()].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")) });
});
