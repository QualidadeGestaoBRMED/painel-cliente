-- Login por código enviado por e-mail (perfis de cliente). Um código ativo por e-mail: pedir outro
-- substitui o anterior. Só o hash do código fica gravado.
--   attempts            tentativas erradas do código atual (no limite, o código deixa de valer);
--   sent_at             último envio, para o intervalo mínimo entre reenvios;
--   window_started_at / send_count   envios na janela de 1 hora, para o teto por e-mail.
create table if not exists login_codes (
  email text primary key,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0,
  sent_at timestamptz not null,
  window_started_at timestamptz not null,
  send_count integer not null default 1
);
