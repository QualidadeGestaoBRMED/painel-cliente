import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { PAGINAS_DO_ADMIN, pode } from "@/src/modulos/acesso/perfis";
import { identidadeDe } from "@/src/modulos/acesso/servidor";

// Início do admin: a primeira página que os escopos da pessoa abrem.
export default async function AdminInicio() {
  const session = await auth();
  const quem = await identidadeDe(session?.user?.email);
  const pagina = (Object.keys(PAGINAS_DO_ADMIN) as Array<keyof typeof PAGINAS_DO_ADMIN>).find((chave) => pode(quem, ...PAGINAS_DO_ADMIN[chave]));
  redirect(pagina ? `/admin/${pagina}` : "/");
}
