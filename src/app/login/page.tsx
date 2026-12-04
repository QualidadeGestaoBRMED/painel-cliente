import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { LoginCliente } from "@/src/app/login/login-cliente";

// Login do cliente: código de 6 dígitos por e-mail. A equipe BR MED entra pelo Google em /login/brmed.
export default async function LoginPage({ searchParams }: { searchParams?: Promise<{ error?: string; expirou?: string }> }) {
  if (await auth()) redirect("/");
  const params = (await searchParams) ?? {};
  const aviso =
    params.error === "AccessDenied"
      ? "Este e-mail não tem acesso ao painel. Peça o cadastro à BR MED."
      : params.expirou === "1"
        ? "Sua sessão expirou. Entre novamente para continuar."
        : undefined;
  return <LoginCliente aviso={aviso} />;
}
