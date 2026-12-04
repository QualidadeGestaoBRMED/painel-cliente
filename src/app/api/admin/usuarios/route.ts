import { NextResponse } from "next/server";

import { registrarEvento } from "@/src/infra/trilha";
import {
  ESCOPOS,
  ESCOPOS_DO_PERFIL,
  PAGINAS_DO_ADMIN,
  PERFIS_DA_EQUIPE,
  escoposParaGravar,
  podeGerirPerfil,
  podePersonalizarEscopos,
} from "@/src/modulos/acesso/perfis";
import { comPermissao } from "@/src/modulos/acesso/rotas";
import { listarUsuarios, removerUsuario, salvarUsuario, usuarioCadastrado } from "@/src/modulos/acesso/repositorio";
import { superAdminDoEnv } from "@/src/modulos/acesso/servidor";
import { emailValido } from "@/src/modulos/admin/servidor";
import { env } from "@/src/config";

// Equipe BR MED (Coordenadores de Contas e Membros BR MED). Os super admins do ALLOWED_EMAILS_NR_01 vêm à
// parte e não se alteram pela tela. Junto vão os escopos, os padrões de cada perfil e o que quem pede
// pode fazer, para a tela não oferecer o que o servidor recusaria.
export const GET = comPermissao(PAGINAS_DO_ADMIN.usuarios, async (_req, { quem }) => {
  const doEnv = env.superAdmins();
  return NextResponse.json({
    usuarios: await listarUsuarios(),
    superAdminsDoEnv: doEnv,
    escopos: ESCOPOS,
    padroes: ESCOPOS_DO_PERFIL,
    pode: {
      perfis: PERFIS_DA_EQUIPE.filter((perfil) => podeGerirPerfil(quem, perfil)),
      personalizarEscopos: podePersonalizarEscopos(quem),
    },
  });
});

// Cadastra ou altera alguém da equipe. Cada um só cadastra os perfis que pode gerir (o coordenador, só
// Membros BR MED) e só o super admin personaliza escopos; os demais gravam os do perfil.
export const POST = comPermissao(PAGINAS_DO_ADMIN.usuarios, async (req, { email: autor, quem, req: ctx }) => {
  const corpo = (await req.json().catch(() => null)) as { email?: unknown; perfil?: unknown; permissoes?: unknown } | null;
  const email = typeof corpo?.email === "string" ? corpo.email.trim().toLowerCase() : "";
  if (!emailValido(email)) return NextResponse.json({ error: "E-mail inválido." }, { status: 400 });
  const perfil = PERFIS_DA_EQUIPE.find((item) => item === corpo?.perfil);
  if (!perfil) return NextResponse.json({ error: "Perfil inválido." }, { status: 400 });
  if (!podeGerirPerfil(quem, perfil)) return NextResponse.json({ error: "Você não pode cadastrar este perfil." }, { status: 403 });
  if (superAdminDoEnv(email)) return NextResponse.json({ error: "Este e-mail já é super admin pela configuração do servidor." }, { status: 422 });
  if (email === autor) return NextResponse.json({ error: "Você não pode alterar o próprio perfil." }, { status: 422 });
  // Alterar alguém de outro perfil também exige poder geri-lo (o coordenador não rebaixa um coordenador).
  const atual = await usuarioCadastrado(email);
  if (atual && !podeGerirPerfil(quem, atual.perfil)) return NextResponse.json({ error: "Você não pode alterar este usuário." }, { status: 403 });

  const pedidas = Array.isArray(corpo?.permissoes) ? corpo.permissoes.filter((id): id is string => typeof id === "string") : null;
  if (pedidas && !podePersonalizarEscopos(quem)) return NextResponse.json({ error: "Só o super admin personaliza escopos." }, { status: 403 });
  await salvarUsuario(email, perfil, pedidas ? escoposParaGravar(perfil, pedidas) : null, autor);
  await registrarEvento({ acao: "admin.usuario_salvo", email: autor, alvo: email, detalhes: { perfil, anterior: atual?.perfil ?? null, escopos: pedidas } }, ctx);
  return new Response(null, { status: 204 });
});

export const DELETE = comPermissao(PAGINAS_DO_ADMIN.usuarios, async (req, { email: autor, quem, req: ctx }) => {
  const email = new URL(req.url).searchParams.get("email")?.trim().toLowerCase();
  if (!email) return NextResponse.json({ error: "Informe o e-mail." }, { status: 400 });
  if (email === autor) return NextResponse.json({ error: "Você não pode remover o próprio acesso." }, { status: 422 });
  const atual = await usuarioCadastrado(email);
  if (!atual) return NextResponse.json({ error: "Usuário não encontrado." }, { status: 404 });
  if (!podeGerirPerfil(quem, atual.perfil)) return NextResponse.json({ error: "Você não pode remover este usuário." }, { status: 403 });
  await removerUsuario(email);
  await registrarEvento({ acao: "admin.usuario_removido", email: autor, alvo: email, detalhes: { perfil: atual.perfil } }, ctx);
  return new Response(null, { status: 204 });
});
