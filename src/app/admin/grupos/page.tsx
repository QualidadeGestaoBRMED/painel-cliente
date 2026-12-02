import { PAGINAS_DO_ADMIN } from "@/src/modulos/acesso/perfis";
import { Suspense } from "react";

import { exigirPermissao } from "@/src/modulos/admin/pagina";
import { GruposEAcessos } from "@/src/modulos/admin/tela/grupos-e-acessos";

export default async function PaginaGrupos() {
  await exigirPermissao(PAGINAS_DO_ADMIN.grupos);
  // A tela lê a URL (useSearchParams).
  return (
    <Suspense>
      <GruposEAcessos />
    </Suspense>
  );
}
