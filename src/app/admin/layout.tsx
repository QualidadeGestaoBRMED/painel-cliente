import type { Metadata } from "next";
import type { ReactNode } from "react";

import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { perfilInterno } from "@/src/modulos/acesso/perfis";
import { perfilDe } from "@/src/modulos/acesso/servidor";
import { AdminArea } from "@/src/modulos/admin/tela/area";

export const metadata: Metadata = {
  title: "Admin | Acompanhamento NR-01 | BR MED",
};

// Área administrativa: só super admin e customer. Cada página confere a própria permissão.
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const session = await auth();
  if (!session?.user?.email) redirect("/login");
  const perfil = await perfilDe(session.user.email);
  if (!perfil || !perfilInterno(perfil)) redirect("/");
  return (
    <AdminArea perfil={perfil} usuario={session.user.email}>
      {children}
    </AdminArea>
  );
}
