import "server-only";

import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { pode, type Permissao } from "@/src/modulos/acesso/perfis";
import { identidadeDe } from "@/src/modulos/acesso/servidor";

// Páginas da área administrativa: sem nenhum dos escopos, volta para o início do admin.
export async function exigirPermissao(permissoes: Permissao[]) {
  const session = await auth();
  const quem = await identidadeDe(session?.user?.email);
  if (!pode(quem, ...permissoes)) redirect("/admin");
  return { email: session?.user?.email ?? "", quem };
}
