import { exigirPermissao } from "@/src/modulos/admin/pagina";
import { RegrasDoSistema } from "@/src/modulos/admin/tela/regras";

export default async function PaginaRegras() {
  await exigirPermissao("gerir_regras");
  return <RegrasDoSistema />;
}
