import { exigirPermissao } from "@/src/modulos/admin/pagina";
import { AuditoriaDosDados } from "@/src/modulos/auditoria/tela/auditoria";

export default async function PaginaAuditoria() {
  await exigirPermissao("ver_auditoria");
  return <AuditoriaDosDados />;
}
