"use client";

import type { ReactNode } from "react";

import { Building2, LayoutDashboard, ShieldAlert, SlidersHorizontal, UsersRound } from "lucide-react";

import { PAGINAS_DO_ADMIN, pode, ROTULO_DO_PERFIL, type Identidade } from "@/src/modulos/acesso/perfis";
import { AdminShell, type GrupoMenu } from "@/src/modulos/admin/tela/shell";

// Menu da área administrativa conforme os escopos de quem entra: cada item só aparece se a pessoa pode
// abrir a página.
export function AdminArea({ quem, usuario, children }: { quem: Identidade; usuario: string; children: ReactNode }) {
  const pagina = (chave: keyof typeof PAGINAS_DO_ADMIN) => pode(quem, ...PAGINAS_DO_ADMIN[chave]);
  const itensDosDados = [
    ...(pagina("auditoria") ? [{ rotulo: "Auditoria", icone: ShieldAlert, href: "/admin/auditoria" }] : []),
    ...(pagina("grupos") ? [{ rotulo: "Grupos e acessos", icone: Building2, href: "/admin/grupos" }] : []),
  ];
  const itensDoSistema = [
    ...(pagina("usuarios") ? [{ rotulo: "Usuários BR MED", icone: UsersRound, href: "/admin/usuarios" }] : []),
    ...(pagina("regras") ? [{ rotulo: "Regras do sistema", icone: SlidersHorizontal, href: "/admin/regras" }] : []),
  ];
  const grupos: GrupoMenu[] = [
    ...(itensDosDados.length ? [{ titulo: "Dados", itens: itensDosDados }] : []),
    ...(itensDoSistema.length ? [{ titulo: "Sistema", itens: itensDoSistema }] : []),
    { titulo: "Cliente", itens: [{ rotulo: "Ver o painel do cliente", icone: LayoutDashboard, href: "/" }] },
  ];
  return (
    <AdminShell grupos={grupos} usuario={usuario} perfil={ROTULO_DO_PERFIL[quem.perfil]}>
      {children}
    </AdminShell>
  );
}

// Cabeçalho de cada página da área administrativa.
export function TituloDaPagina({ titulo, descricao, acoes }: { titulo: string; descricao?: string; acoes?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-xl font-medium leading-tight tracking-[-0.02em] text-[#193B4F] sm:text-[1.625rem]">{titulo}</h1>
        {descricao ? <p className="mt-1 max-w-3xl text-[13px] text-[#767A7B]">{descricao}</p> : null}
      </div>
      {acoes}
    </div>
  );
}
