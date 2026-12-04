-- Trilha de auditoria de segurança: quem fez o quê, de qual IP. Uma linha por evento (login pedido,
-- entrada, recusa, limite excedido, alteração no admin). Só cresce: nada no painel apaga ou edita.
--   action      nome do evento, ex.: login.entrou, admin.acesso_salvo;
--   actor_email quem agiu (o e-mail informado no login, mesmo sem conta; nulo quando não há);
--   target      sobre o que agiu (e-mail cadastrado, grupo...);
--   details     o resto, livre.
create table if not exists audit_events (
  id bigserial primary key,
  occurred_at timestamptz not null default now(),
  action text not null,
  actor_email text,
  ip text not null,
  user_agent text,
  request_id text,
  target text,
  details jsonb not null default '{}'::jsonb
);
create index if not exists audit_events_occurred_at_idx on audit_events (occurred_at desc);
create index if not exists audit_events_actor_idx on audit_events (actor_email, occurred_at desc);
create index if not exists audit_events_ip_idx on audit_events (ip, occurred_at desc);

-- Limite de tentativas em janela fixa, por chave (ex.: login:pedido:ip:200.1.2.3). No banco, e não em
-- memória, para valer igual em todas as instâncias do painel.
create table if not exists rate_limits (
  key text primary key,
  window_started_at timestamptz not null,
  hits integer not null
);
