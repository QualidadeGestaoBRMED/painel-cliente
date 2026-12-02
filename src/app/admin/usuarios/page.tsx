import { PAGINAS_DO_ADMIN } from "@/src/modulos/acesso/perfis";
import { exigirPermissao } from "@/src/modulos/admin/pagina";
import { Usuarios } from "@/src/modulos/admin/tela/usuarios";

export default async function PaginaUsuarios() {
  await exigirPermissao(PAGINAS_DO_ADMIN.usuarios);
  return <Usuarios />;
}
