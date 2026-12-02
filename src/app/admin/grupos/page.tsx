import { Suspense } from "react";

import { exigirPermissao } from "@/src/modulos/admin/pagina";
import { GruposEAcessos } from "@/src/modulos/admin/tela/grupos-e-acessos";

export default async function PaginaGrupos() {
  await exigirPermissao("gerir_grupos_e_acessos");
  // A tela lê a URL (useSearchParams).
  return (
    <Suspense>
      <GruposEAcessos />
    </Suspense>
  );
}
