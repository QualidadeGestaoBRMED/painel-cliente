import { NextResponse } from "next/server";

import { comPermissao } from "@/src/modulos/acesso/rotas";
import { listarUsuarios, removerUsuario, salvarUsuario } from "@/src/modulos/acesso/repositorio";
import { superAdminDoEnv } from "@/src/modulos/acesso/servidor";
import { emailValido } from "@/src/modulos/admin/servidor";

const PERFIS = ["member", "customer"] as const;

// Usuários internos (member e customer). Super admin é só quem está em ALLOWED_EMAILS_NR_01: vem à
// parte e não se altera pela tela.
export const GET = comPermissao("gerir_usuarios", async () => {
  const doEnv = (process.env.ALLOWED_EMAILS_NR_01 ?? "").split(",").map((item) => item.trim().toLowerCase()).filter(Boolean);
  return NextResponse.json({ usuarios: await listarUsuarios(), superAdminsDoEnv: doEnv });
});

export const POST = comPermissao("gerir_usuarios", async (req, { email: autor }) => {
  const corpo = (await req.json().catch(() => null)) as { email?: unknown; perfil?: unknown } | null;
  const email = typeof corpo?.email === "string" ? corpo.email.trim().toLowerCase() : "";
  if (!emailValido(email)) return NextResponse.json({ error: "E-mail inválido." }, { status: 400 });
  const perfil = PERFIS.find((item) => item === corpo?.perfil);
  if (!perfil) return NextResponse.json({ error: "Perfil inválido." }, { status: 400 });
  if (superAdminDoEnv(email)) return NextResponse.json({ error: "Este e-mail já é super admin pela configuração do servidor." }, { status: 422 });
  await salvarUsuario(email, perfil, autor);
  return new Response(null, { status: 204 });
});

export const DELETE = comPermissao("gerir_usuarios", async (req, { email: autor }) => {
  const email = new URL(req.url).searchParams.get("email")?.trim().toLowerCase();
  if (!email) return NextResponse.json({ error: "Informe o e-mail." }, { status: 400 });
  if (email === autor) return NextResponse.json({ error: "Você não pode remover o próprio acesso." }, { status: 422 });
  await removerUsuario(email);
  return new Response(null, { status: 204 });
});
