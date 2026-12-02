-- Super admin passa a ser só quem está em ALLOWED_EMAILS_NR_01. O perfil cadastrável na tela, além do
-- customer, é o member (customer que também cadastra usuários). Quem estava como super_admin no banco
-- vira member: perde só as regras do sistema.
alter table painel_cliente_usuarios drop constraint if exists painel_cliente_usuarios_perfil_check;
update painel_cliente_usuarios set perfil = 'member' where perfil = 'super_admin';
alter table painel_cliente_usuarios add constraint painel_cliente_usuarios_perfil_check check (perfil in ('member', 'customer'));
