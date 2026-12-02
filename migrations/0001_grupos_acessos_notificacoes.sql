-- Grupos (grupo_id do BR NET → grupo do snapshot), acessos por e-mail e notificações lidas.
-- `if not exists`: os bancos de dev já tinham estas tabelas, criadas na primeira leitura.
create table if not exists painel_cliente_grupos (
  grupo_id text primary key,
  grupo_nome text not null,
  atualizado_por text not null,
  atualizado_em timestamptz not null default now()
);

create table if not exists painel_cliente_acessos (
  email text not null,
  grupo_id text not null references painel_cliente_grupos (grupo_id) on delete cascade,
  -- Nomes das unidades que o e-mail vê; vazio = o grupo inteiro.
  unidades text[] not null default '{}',
  criado_por text not null,
  criado_em timestamptz not null default now(),
  primary key (email, grupo_id)
);

create table if not exists painel_cliente_notificacoes_lidas (
  email text not null,
  notificacao_id text not null,
  lida_em timestamptz not null default now(),
  primary key (email, notificacao_id)
);
