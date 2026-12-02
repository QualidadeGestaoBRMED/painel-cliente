import { PAGINAS_DO_ADMIN } from "@/src/modulos/acesso/perfis";
import { exigirPermissao } from "@/src/modulos/admin/pagina";
import { AuditoriaDosDados } from "@/src/modulos/auditoria/tela/auditoria";

export default async function PaginaAuditoria() {
  await exigirPermissao(PAGINAS_DO_ADMIN.auditoria);
  return <AuditoriaDosDados />;
}
