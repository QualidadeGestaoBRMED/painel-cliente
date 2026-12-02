-- Empresa do BR NET de cada card pai, lida da API do Pipefy: o campo "[New] Informar a empresa
-- (BR NET)" aponta (array_value) para um registro da tabela "DB - BR NET", que tem group_id e
-- empresa_id. O snapshot só guarda o texto do campo, por isso a leitura fica aqui.

-- Registros da tabela "DB - BR NET" já lidos.
create table painel_cliente_empresas (
  record_id text primary key,
  group_id text,
  group_name text,
  empresa_id text,
  empresa_name text,
  cnpj text,
  lido_em timestamptz not null default now()
);
create index painel_cliente_empresas_group_id on painel_cliente_empresas (group_id);

-- Card pai → registro da empresa. record_id nulo: o card não tem o campo preenchido.
create table painel_cliente_cards_empresa (
  card_id text primary key,
  record_id text,
  lido_em timestamptz not null default now()
);

-- O acesso por unidade passa a ser pelo empresa_id do BR NET, e não pelo nome da unidade.
-- Acesso restrito a unidades por nome não tem como ser convertido aqui: é apagado (fica mais
-- restrito, nunca mais amplo) e precisa ser cadastrado de novo.
alter table painel_cliente_acessos add column empresas text[] not null default '{}';
delete from painel_cliente_acessos where cardinality(unidades) > 0;
alter table painel_cliente_acessos drop column unidades;
