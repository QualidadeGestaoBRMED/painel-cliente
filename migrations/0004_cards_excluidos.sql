-- Card que o Pipefy não encontra mais (excluído) fica marcado em vez de apagado, e o painel o ignora.
-- A tabela é do snapshot (criada pelo sync); a coluna é opcional, então quem grava sem citá-la (o sync
-- do painel-copsoq) continua funcionando. `if exists`: banco sem snapshot ainda não tem a tabela, e o
-- sync deste projeto cria a coluna ao criá-la.
alter table if exists dashboard_pipefy_cards add column if not exists deleted_at timestamptz;
