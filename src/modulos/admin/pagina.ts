import "server-only";

import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { pode, type Permissao } from "@/src/modulos/acesso/perfis";
import { perfilDe } from "@/src/modulos/acesso/servidor";

// Páginas da área administrativa: sem a permissão, volta para o início do admin.
export async function exigirPermissao(permissao: Permissao) {
  const session = await auth();
  const perfil = await perfilDe(session?.user?.email);
  if (!pode(perfil, permissao)) redirect("/admin");
  return { email: session?.user?.email ?? "", perfil };
}
