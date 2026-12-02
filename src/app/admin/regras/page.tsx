import { PAGINAS_DO_ADMIN } from "@/src/modulos/acesso/perfis";
import { exigirPermissao } from "@/src/modulos/admin/pagina";
import { RegrasDoSistema } from "@/src/modulos/admin/tela/regras";

export default async function PaginaRegras() {
  await exigirPermissao(PAGINAS_DO_ADMIN.regras);
  return <RegrasDoSistema />;
}
