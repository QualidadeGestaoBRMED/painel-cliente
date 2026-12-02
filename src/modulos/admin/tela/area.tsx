"use client";

import type { ReactNode } from "react";

import { Building2, LayoutDashboard, ShieldAlert, SlidersHorizontal, UsersRound } from "lucide-react";

import { pode, ROTULO_DO_PERFIL, type Perfil } from "@/src/modulos/acesso/perfis";
import { AdminShell, type GrupoMenu } from "@/src/modulos/admin/tela/shell";

// Menu da área administrativa conforme o perfil: o customer vê grupos e auditoria; o member também
// usuários; o super admin também as regras do sistema.
export function AdminArea({ perfil, usuario, children }: { perfil: Perfil; usuario: string; children: ReactNode }) {
  const grupos: GrupoMenu[] = [
    {
      titulo: "Dados",
      itens: [
        { rotulo: "Auditoria", icone: ShieldAlert, href: "/admin/auditoria" },
        { rotulo: "Grupos e acessos", icone: Building2, href: "/admin/grupos" },
      ],
    },
    ...(pode(perfil, "gerir_usuarios")
      ? [
          {
            titulo: "Sistema",
            itens: [
              { rotulo: "Usuários", icone: UsersRound, href: "/admin/usuarios" },
              ...(pode(perfil, "gerir_regras") ? [{ rotulo: "Regras do sistema", icone: SlidersHorizontal, href: "/admin/regras" }] : []),
            ],
          },
        ]
      : []),
    { titulo: "Cliente", itens: [{ rotulo: "Ver o painel do cliente", icone: LayoutDashboard, href: "/" }] },
  ];
  return (
    <AdminShell grupos={grupos} usuario={usuario} perfil={ROTULO_DO_PERFIL[perfil]}>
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
