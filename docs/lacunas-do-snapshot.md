# Lacunas do snapshot do Pipefy no painel do cliente

O painel do cliente (MVP) é montado só com o snapshot do Pipefy que o `painel-copsoq` grava no Neon e com a
API do COPSOQ. Este documento lista o que esse snapshot não traz, ou traz incompleto, e como isso aparece na tela.
Os códigos `L…` aparecem no código (`ClienteEvento.lacuna`, em `src/core/services/cliente-jornada.service.ts`)
e na tela como "data ainda não registrada".

Regra do painel: **não inventar data**. O que não tem registro aparece sem data.

Números do snapshot gravado em 01/12/2026 06:52 (UTC): 100 grupos com jornada NR-01, 729 unidades, 823 linhas NR-01.

## 1. Identidade: grupo, unidade e login

| Código | Lacuna | Efeito no painel | Como resolver |
|---|---|---|---|
| G1 | O snapshot não guarda o `grupo_id` do BR NET, só o texto do grupo. | Resolvido fora do snapshot: o painel lê pela API do Pipefy o registro "DB - BR NET" ligado ao campo "[New] Informar a empresa (BR NET)" do card pai (`group_id`, `empresa_id`), com cache no banco. Card pai NR-01 sem o campo preenchido fica fora de qualquer grupo; a auditoria lista cada um (2 em 02/12/2026). | O sync do painel-copsoq gravar o `array_value` do campo e os registros da tabela, para o painel não precisar da API. |
| G5 | O `tipoDemanda` da linha não vem de um campo: o sync deduz o tipo procurando "AEP"/"AET" nos campos preenchidos. Erra 43 dos 83 filhos de RDT (marcados como AEP), filhos de Mapeamento (marcados como AET) e 18 filhos com objetivo AEP marcados como AET. | O tipo do filho vem dos campos do card: "Serviço Solicitado - RDT", "Serviço Solicitado - Mapeamento Psicossocial (NR1)" e "Objetivo da análise" (AEP ou AET). O `tipoDemanda` só vale sem esses campos (42 filhos). Filho de RDT não entra no painel do cliente. | O sync ler esses campos em vez de deduzir pelo texto. |
| G2 | A unidade é o card pai do Pipefy; a mesma empresa pode ter mais de uma demanda. | O acesso por unidade é gravado pelo `empresa_id` do BR NET e vale para todas as demandas da empresa. | — |
| G3 | O Pipefy tem cards de teste ("GRUPO TESTE", cards abertos pela equipe). | O painel não os separa: aparecem como qualquer outra demanda, inclusive na auditoria. | Excluir ou arquivar os cards de teste no Pipefy. |
| G4 | O login é Google. | O cliente só entra se o e-mail cadastrado tiver conta Google (Gmail ou Workspace). | Login do BR NET, ou link mágico por e-mail. |

## 2. Atualização

| Código | Lacuna | Efeito no painel | Como resolver |
|---|---|---|---|
| A1 | O snapshot estava com mais de 12 horas de atraso: última gravação às 06:52 UTC, conferida às 19:14 UTC de 01/12/2026. O workflow `sync-dashboard.yml` deveria rodar a cada 30 minutos. | Fases, campos e anexos mostram o Pipefy de horas atrás. Status das avaliações, quórum (em toda tela) e o sino vêm do COPSOQ ao vivo. | Ver as execuções do workflow no GitHub. Mostrar ao cliente a data de atualização (`painel.atualizadoEm` já chega à tela). |
| A2 | Mesmo funcionando, o snapshot atualiza no máximo a cada 30 minutos. | Uma mudança de fase no Pipefy leva até 30 minutos para chegar ao cliente. | Aceitar no MVP. |

## 3. Regras da jornada e o que falta para elas

A jornada de cada unidade sai do **card filho** do serviço (fase, campos e anexos) e da **API do
COPSOQ** (`/api/v2/avaliacoes`). As regras estão em `src/core/services/aep-fatos.service.ts`.

| Etapa | Regra | Fonte |
|---|---|---|
| Solicitação recebida | Entrada do **card pai** em "Start form" | `dashboard_pipefy_cards` |
| Visita | "Será realizada visita externa? (NR1)" = Não: sem visita, valendo sobre a data e a fase (se o card tiver data ou estiver no agendamento, a auditoria aponta). Senão, campo "Informar data inicial da realização da visita". Vazio e fora de "Agendamento de Visita Externa": sem visita. Vazio no agendamento: em aberto (pendência do cliente). Data futura: prevista. Data passada: feita. Data futura com a AEP já concluída ou entregue: feita na data marcada (foi adiantada), e a auditoria pede a data real | Card filho |
| Questionário | Status da avaliação: `agendada` (não aberta), `em_andamento` (coleta aberta), qualquer outro (coleta encerrada). Envio = `created_at`; fim da coleta = `quorum_reached_at`. Arquivada só conta se o laudo está anexado no card filho (com ou sem quórum), e aí foi finalizada; sem o laudo, é desconsiderada. Sem pesquisa ligada ao filho: questionário não disparado. Card de pesquisa sem avaliação no COPSOQ: erro | API do COPSOQ |
| Elaboração da AEP iniciada | Coleta encerrada e visita feita (ou sem visita). Data: o que terminou por último (visita ou quórum atingido) | Calculado |
| Elaboração da AEP concluída | Passou por "Enviar Demandas para a Próxima Área (Segurança do Trabalho)" e tem anexo em "Laudo - COPSOQ - AEP", em "Documento Segurança (PDF)" e, se houve visita, em "Anexar relatório elaborado". Data: entrada naquela fase | Card filho |
| AEP entregue | Passou por "Demanda Finalizada Cliente" e o COPSOQ está `finalizado` (ou arquivado com o laudo anexado). Data: entrada naquela fase | Card filho + COPSOQ |

Não há etapa de apresentação: depois da elaboração vem a AEP entregue.

| Código | Lacuna | Efeito no painel | Como resolver |
|---|---|---|---|
| L2 | O snapshot do painel-copsoq não guarda **quando** um campo foi preenchido. | "Você escolheu a data da visita" fica sem data. | O sync deste projeto (`src/sync`, só em dev por enquanto) já grava `filled_at`; em produção, depende de o sync que grava o snapshot passar a fazer o mesmo. |
| L10 | O envio do questionário é a criação da avaliação no COPSOQ (`created_at`): o `sent_at` vem vazio em quase todas (1 de 57 no grupo 3272). | Se a campanha for criada antes de disparada, a data mostrada é a da criação. | Registrar `sent_at` no COPSOQ e voltar a usá-lo. |
| L4 | Lembretes e reenvios vêm do último envio na lista de participantes do COPSOQ. | Pesquisa sem participantes no COPSOQ fica sem data. | — |
| L11 | Card de pesquisa no Pipefy sem a avaliação no COPSOQ (pela listagem do grupo). | É erro: o questionário aparece como não enviado. No grupo 3272 não há nenhum caso. | Corrigir o card filho ou registrar a avaliação no COPSOQ. |
| L13 | `quorum_reached_at` vazio nas 57 avaliações do grupo 3272. | Sem quórum atingido, nenhuma coleta encerra pela data, e a elaboração não tem data de início. | Conferir no COPSOQ se o campo é gravado quando o quórum bate. |
| L12 | O sync do painel-copsoq não pede `lastTimeIn` ao Pipefy. | Nas finalizações vale a última entrada; sem ela, cai na primeira. | O sync deste projeto já grava `lastTimeIn`; em produção, depende do sync que grava o snapshot. |
| L7 | `prazo_de_entrega_do_relat_rio` não muda quando o prazo passa. | Por enquanto o painel não mostra previsão de entrega ao cliente: durante a elaboração ele vê só "em andamento", e a auditoria não cobra o prazo. | Voltar a mostrar quando a BR MED registrar o prazo revisado. |

## 3b. Cards excluídos no Pipefy

| Código | Lacuna | Efeito no painel | Como resolver |
|---|---|---|---|
| E1 | O sync do painel-copsoq só faz upsert em `dashboard_pipefy_cards`: card excluído no Pipefy fica na tabela e volta ao estado do sync incremental. | Demanda ou pesquisa que não existe mais pode aparecer. | Coluna `deleted_at` (migrations/0004): o sync deste projeto marca os cards que o Pipefy não encontra mais e o painel os ignora. Em produção, depende do sync que grava o snapshot. |

## 4. Pesquisa e serviço

| Código | Lacuna | Efeito no painel |
|---|---|---|
| Q1 | O quórum vem sempre do COPSOQ ao vivo (`status-quorum?agrupamento=por_ghe`, política híbrida), nunca da cópia `quorum_data` do card no Pipefy. Na AEP o quórum é por GHE: fecha quando cada GHE chega ao próprio mínimo (a visão por setor é a fórmula antiga). Pesquisa sem participantes ou sem mínimo por GHE no COPSOQ volta sem quórum; se o COPSOQ falhar, também. | Sem anel de quórum; na matriz, "Respondendo". |
| Q2 | 192 coletas abertas há mais de 90 dias, incluindo pesquisas que nunca fecharam no Pipefy. | Contam como pendência do cliente ("Engajar participantes"), e a "mais antiga" passa de 200 dias. |
| Q3 | 46 unidades com AEP sem pesquisa ligada no Pipefy. | Sem a coluna de questionário e sem a aba de participantes. |
| Q4 | 20 unidades com serviço "OUTROS" (em definição) e 1 sem serviço. | Aparecem como "Escopo em definição". |

## 5. O que não existe nesta versão

Estes recursos dependiam do backend (Jornada) ou do operacional e saíram do MVP:

- **Escolher a data** da visita no painel. O cliente vê "a BR MED combina a data com você".
- **Etapa de apresentação.** Depois da elaboração vem a AEP entregue.
- **Solicitar avaliação** e acompanhar as solicitações.
- **Gerir participantes** (cadastrar, editar, desativar, reenviar o convite). A aba fica só de leitura. Isso continua no painel-copsoq.
- **Estado do processamento no COPSOQ** (processando, falha ao criar ou disparar a pesquisa). A Jornada mostrava; o snapshot não tem.
- **Notificação por e-mail.** O aviso de quórum atingido fica só no sino do painel. E-mail precisa de um provedor configurado.
