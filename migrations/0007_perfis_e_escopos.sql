-- Perfis oficiais: Coordenador de Contas e Membro BR MED (equipe), Ponto focal Cliente e Membro Cliente
-- (cliente); super admin continua vindo só de ALLOWED_EMAILS_NR_01.
--   member   (cadastrava usuários)          -> coordenador_de_contas
--   customer (grupos, acessos e auditoria)  -> membro_brmed
-- `permissoes`: escopos personalizados pelo super admin; null = os do perfil.
alter table painel_cliente_usuarios drop constraint if exists painel_cliente_usuarios_perfil_check;
update painel_cliente_usuarios set perfil = 'coordenador_de_contas' where perfil = 'member';
update painel_cliente_usuarios set perfil = 'membro_brmed' where perfil = 'customer';
alter table painel_cliente_usuarios
  add constraint painel_cliente_usuarios_perfil_check check (perfil in ('coordenador_de_contas', 'membro_brmed')),
  add column if not exists permissoes text[];

-- Perfil do cliente em cada acesso a um grupo. Os acessos que já existem ficam como Membro Cliente.
alter table painel_cliente_acessos
  add column if not exists perfil text not null default 'membro_cliente'
    check (perfil in ('ponto_focal_cliente', 'membro_cliente'));
