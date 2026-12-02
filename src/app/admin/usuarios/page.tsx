import { exigirPermissao } from "@/src/modulos/admin/pagina";
import { Usuarios } from "@/src/modulos/admin/tela/usuarios";

export default async function PaginaUsuarios() {
  await exigirPermissao("gerir_usuarios");
  return <Usuarios />;
}
