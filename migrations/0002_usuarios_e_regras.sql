-- Perfis internos e regras do sistema.
-- super_admin: os e-mails de ALLOWED_EMAILS_NR_01 (sempre) e os cadastrados aqui.
-- customer: equipe da BR MED que cadastra grupos e acessos e vê a auditoria.
-- client não fica aqui: é quem tem linha em painel_cliente_acessos.
create table painel_cliente_usuarios (
  email text primary key,
  perfil text not null check (perfil in ('super_admin', 'customer')),
  criado_por text not null,
  criado_em timestamptz not null default now()
);

-- Regras do sistema que o super_admin ajusta na tela (chave → valor em JSON).
create table painel_cliente_regras (
  chave text primary key,
  valor jsonb not null,
  atualizado_por text not null,
  atualizado_em timestamptz not null default now()
);
