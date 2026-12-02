-- Database names in English, without the painel_cliente_ prefix. Tables inherited from the
-- painel-copsoq database (dashboard_*, reenvio_*) are left untouched. Renames keep every row; stored
-- profile, permission and setting ids are converted to their English names.
--
--   painel_cliente_grupos              -> groups
--   painel_cliente_acessos             -> client_access
--   painel_cliente_usuarios            -> staff_users
--   painel_cliente_regras              -> settings
--   painel_cliente_notificacoes_lidas  -> read_notifications
--   painel_cliente_empresas            -> brnet_companies
--   painel_cliente_cards_empresa       -> card_companies
--   (painel_cliente_migrations -> schema_migrations is done by scripts/migrar.mjs)

-- Renames a constraint only when it exists under the old name (databases created before the
-- migrations may have slightly different names).
create or replace function pg_temp.rename_constraint(tabela regclass, antigo text, novo text) returns void as $$
begin
  if exists (select 1 from pg_constraint where conrelid = tabela and conname = antigo) then
    execute format('alter table %s rename constraint %I to %I', tabela, antigo, novo);
  end if;
end $$ language plpgsql;

-- groups
alter table painel_cliente_grupos rename to groups;
alter table groups rename column grupo_id to group_id;
alter table groups rename column grupo_nome to group_name;
alter table groups rename column atualizado_por to released_by;
alter table groups rename column atualizado_em to released_at;
select pg_temp.rename_constraint('groups', 'painel_cliente_grupos_pkey', 'groups_pkey');

-- client_access (the row is rewritten on every change, so it holds the last update)
alter table painel_cliente_acessos rename to client_access;
alter table client_access rename column grupo_id to group_id;
alter table client_access rename column perfil to role;
alter table client_access rename column empresas to company_ids;
alter table client_access rename column criado_por to updated_by;
alter table client_access rename column criado_em to updated_at;
select pg_temp.rename_constraint('client_access', 'painel_cliente_acessos_pkey', 'client_access_pkey');
select pg_temp.rename_constraint('client_access', 'painel_cliente_acessos_grupo_id_fkey', 'client_access_group_id_fkey');
alter table client_access drop constraint if exists painel_cliente_acessos_perfil_check;
alter table client_access alter column role drop default;
update client_access set role = case role when 'ponto_focal_cliente' then 'client_focal_point' else 'client_member' end;
alter table client_access
  alter column role set default 'client_member',
  add constraint client_access_role_check check (role in ('client_focal_point', 'client_member'));

-- staff_users
alter table painel_cliente_usuarios rename to staff_users;
alter table staff_users rename column perfil to role;
alter table staff_users rename column permissoes to permissions;
alter table staff_users rename column criado_por to updated_by;
alter table staff_users rename column criado_em to updated_at;
select pg_temp.rename_constraint('staff_users', 'painel_cliente_usuarios_pkey', 'staff_users_pkey');
alter table staff_users drop constraint if exists painel_cliente_usuarios_perfil_check;
update staff_users set role = case role when 'coordenador_de_contas' then 'account_coordinator' else 'brmed_member' end;
update staff_users
   set permissions = array(
     select case p
       when 'ver_paineis_dos_clientes' then 'view_client_panels'
       when 'ver_auditoria' then 'view_audit'
       when 'adicionar_clientes' then 'add_clients'
       when 'remover_clientes' then 'remove_clients'
       when 'liberar_grupos' then 'release_groups'
       when 'excluir_grupos' then 'delete_groups'
       when 'gerir_membros_brmed' then 'manage_brmed_members'
       when 'gerir_coordenadores' then 'manage_account_coordinators'
       when 'gerir_regras' then 'manage_settings'
       else p
     end
     from unnest(permissions) as p
   )
 where permissions is not null;
alter table staff_users add constraint staff_users_role_check check (role in ('account_coordinator', 'brmed_member'));

-- settings
alter table painel_cliente_regras rename to settings;
alter table settings rename column chave to key;
alter table settings rename column valor to value;
alter table settings rename column atualizado_por to updated_by;
alter table settings rename column atualizado_em to updated_at;
select pg_temp.rename_constraint('settings', 'painel_cliente_regras_pkey', 'settings_pkey');
update settings set key = case key
  when 'janelaDoSinoDias' then 'bell_window_days'
  when 'visitaEmAbertoAlertaDias' then 'open_visit_alert_days'
  when 'snapshotAtrasoAlertaHoras' then 'snapshot_delay_alert_hours'
  else key
end;

-- read_notifications
alter table painel_cliente_notificacoes_lidas rename to read_notifications;
alter table read_notifications rename column notificacao_id to notification_id;
alter table read_notifications rename column lida_em to read_at;
select pg_temp.rename_constraint('read_notifications', 'painel_cliente_notificacoes_lidas_pkey', 'read_notifications_pkey');

-- brnet_companies
alter table painel_cliente_empresas rename to brnet_companies;
alter table brnet_companies rename column empresa_id to company_id;
alter table brnet_companies rename column empresa_name to company_name;
alter table brnet_companies rename column lido_em to fetched_at;
select pg_temp.rename_constraint('brnet_companies', 'painel_cliente_empresas_pkey', 'brnet_companies_pkey');
alter index if exists painel_cliente_empresas_group_id rename to brnet_companies_group_id_idx;

-- card_companies
alter table painel_cliente_cards_empresa rename to card_companies;
alter table card_companies rename column lido_em to fetched_at;
select pg_temp.rename_constraint('card_companies', 'painel_cliente_cards_empresa_pkey', 'card_companies_pkey');
