-- A regra "Solicitantes de teste" saiu do sistema: o valor salvo deixa de ser lido.
delete from painel_cliente_regras where chave = 'emailsDeTeste';
