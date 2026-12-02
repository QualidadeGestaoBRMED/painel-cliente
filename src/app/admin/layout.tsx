import type { Metadata } from "next";
import type { ReactNode } from "react";

import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { perfilInterno } from "@/src/modulos/acesso/perfis";
import { identidadeDe } from "@/src/modulos/acesso/servidor";
import { AdminArea } from "@/src/modulos/admin/tela/area";

export const metadata: Metadata = {
  title: "Admin | Acompanhamento NR-01 | BR MED",
};

// Área administrativa: só a equipe BR MED (super admin, Coordenador de Contas, Membro BR MED). Cada
// página confere o próprio escopo.
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const session = await auth();
  if (!session?.user?.email) redirect("/login");
  const quem = await identidadeDe(session.user.email);
  if (!quem || !perfilInterno(quem.perfil)) redirect("/");
  return (
    <AdminArea quem={quem} usuario={session.user.email}>
      {children}
    </AdminArea>
  );
}
