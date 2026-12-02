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
| G1 | O snapshot não guarda o `grupo_id` do BR NET. Só guarda o nome do grupo, como texto ("Grupo Econômico (Conforme BR NET)"). O registro da tabela de empresas, ligado pelo campo "[New] Informar a empresa (BR NET)", tem `group_id` e `empresa_id`, mas o sync guarda só o texto. | Na aba Admin, cada `grupo_id` precisa ser ligado a mano a um grupo do snapshot. O COPSOQ sugere o par (`/avaliacoes?group_id=`), mas só conhece as avaliações registradas pelo `POST /iniciar` (a partir da migration 0020). Grupos antigos não têm sugestão. | Fazer o sync gravar `group_id` e `empresa_id` em cada linha. O COPSOQ já faz essa leitura em `PipefyClienteAdapter`. |
| G5 | O `tipoDemanda` da linha não vem de um campo: o sync deduz o tipo procurando "AEP"/"AET" nos campos preenchidos. Erra 43 dos 83 filhos de RDT (marcados como AEP), filhos de Mapeamento (marcados como AET) e 18 filhos com objetivo AEP marcados como AET. | O tipo do filho vem dos campos do card: "Serviço Solicitado - RDT", "Serviço Solicitado - Mapeamento Psicossocial (NR1)" e "Objetivo da análise" (AEP ou AET). O `tipoDemanda` só vale sem esses campos (42 filhos). Filho de RDT não entra no painel do cliente. | O sync ler esses campos em vez de deduzir pelo texto. |
| G2 | A unidade é o card raiz do Pipefy, e não a empresa do BR NET (o snapshot não tem `empresa_id`). | Cada demanda nova da mesma empresa vira outra unidade: 58 unidades aparecem repetidas no mesmo grupo. O acesso por unidade é gravado pelo **nome** da unidade, para valer para todas as demandas dela. Se a empresa for renomeada no BR NET, o acesso para de valer. | `empresa_id` no snapshot (G1). Com ele, o acesso passa a ser gravado pelo id. |
| G3 | O snapshot tem dados de teste ("GRUPO TESTE"). | O grupo aparece na lista de grupos da aba Admin. | Filtrar no sync, ou arquivar os cards de teste. |
| G4 | O login é Google. | O cliente só entra se o e-mail cadastrado tiver conta Google (Gmail ou Workspace). | Login do BR NET, ou link mágico por e-mail. |

## 2. Atualização

| Código | Lacuna | Efeito no painel | Como resolver |
|---|---|---|---|
| A1 | O snapshot estava com mais de 12 horas de atraso: última gravação às 06:52 UTC, conferida às 19:14 UTC de 01/12/2026. O workflow `sync-dashboard.yml` deveria rodar a cada 30 minutos. | A home, a matriz e as pendências mostram o Pipefy de horas atrás. O quórum ao abrir a unidade e o sino vêm do COPSOQ ao vivo. | Ver as execuções do workflow no GitHub. Mostrar ao cliente a data de atualização (`painel.atualizadoEm` já chega à tela). |
| A2 | Mesmo funcionando, o snapshot atualiza no máximo a cada 30 minutos. | Uma mudança de fase no Pipefy leva até 30 minutos para chegar ao cliente. | Aceitar no MVP. |

## 3. Regras da jornada e o que falta para elas

A jornada de cada unidade sai do **card filho** do serviço (fase, campos e anexos) e da **API do
COPSOQ** (`/api/v2/avaliacoes`). As regras estão em `src/core/services/aep-fatos.service.ts`.

| Etapa | Regra | Fonte |
|---|---|---|
| Solicitação recebida | Entrada do **card pai** em "Start form" | `dashboard_pipefy_cards` |
| Visita | Campo "Informar data inicial da realização da visita". Vazio e fora de "Agendamento de Visita Externa": sem visita. Vazio no agendamento: em aberto (pendência do cliente). Data futura: prevista. Data passada: feita | Card filho |
| Questionário | Status da avaliação: `agendada` (não aberta), `em_andamento` (coleta aberta), qualquer outro (coleta encerrada). Envio = `created_at`; fim da coleta = `quorum_reached_at`. Arquivada só conta se o laudo está anexado no card filho (com ou sem quórum), e aí foi finalizada; sem o laudo, é desconsiderada. Sem pesquisa ligada ao filho: questionário não disparado. Card de pesquisa sem avaliação no COPSOQ: erro | API do COPSOQ |
| Elaboração da AEP iniciada | Coleta encerrada e visita feita (ou sem visita). Data: o que terminou por último (visita ou quórum atingido) | Calculado |
| Elaboração da AEP concluída | Passou por "Enviar Demandas para a Próxima Área (Segurança do Trabalho)" e tem anexo em "Laudo - COPSOQ - AEP", em "Documento Segurança (PDF)" e, se houve visita, em "Anexar relatório elaborado". Data: entrada naquela fase | Card filho |
| AEP entregue | Passou por "Demanda Finalizada Cliente" e o COPSOQ está `finalizado` (ou arquivado com o laudo anexado). Data: entrada naquela fase | Card filho + COPSOQ |

Não há etapa de apresentação: depois da elaboração vem a AEP entregue.

| Código | Lacuna | Efeito no painel | Como resolver |
|---|---|---|---|
| L2 | O snapshot não guarda **quando** um campo foi preenchido, só o valor (`field` e `report_value`). | "Você escolheu a data da visita" aparece sem data. | O sync do painel-copsoq pedir `filled_at` dos campos ao Pipefy e gravar em `fields_json`. O painel já lê esse dado quando ele existir. |
| L10 | O envio do questionário é a criação da avaliação no COPSOQ (`created_at`): o `sent_at` vem vazio em quase todas (1 de 57 no grupo 3272). | Se a campanha for criada antes de disparada, a data mostrada é a da criação. | Registrar `sent_at` no COPSOQ e voltar a usá-lo. |
| L4 | Lembretes e reenvios vêm do último envio na lista de participantes do COPSOQ. | Pesquisa sem participantes no COPSOQ fica sem data. | — |
| L11 | Card de pesquisa no Pipefy sem a avaliação no COPSOQ (pela listagem do grupo). | É erro: o questionário aparece como não enviado. No grupo 3272 não há nenhum caso. | Corrigir o card filho ou registrar a avaliação no COPSOQ. |
| L13 | `quorum_reached_at` vazio nas 57 avaliações do grupo 3272. | Sem quórum atingido, nenhuma coleta encerra pela data, e a elaboração não tem data de início. | Conferir no COPSOQ se o campo é gravado quando o quórum bate. |
| L12 | O sync não pede `lastTimeIn` ao Pipefy: o histórico guarda só `firstTimeIn`, `lastTimeOut` e `duration`. | Nas finalizações ("Enviar Demandas para a Próxima Área…" e "Demanda Finalizada Cliente") vale a última entrada, mas, sem ela, cai na primeira. O painel já lê `lastTimeIn` quando ele existir. | Incluir `lastTimeIn` no `phases_history` das consultas do sync (`pipefy.constants.ts` do painel-copsoq). |
| L7 | `prazo_de_entrega_do_relat_rio` não muda quando o prazo passa. | Previsão vencida vira "Nova previsão em breve". | Prazo revisado registrado pela BR MED. |

## 4. Pesquisa e serviço

| Código | Lacuna | Efeito no painel |
|---|---|---|
| Q1 | 127 pesquisas sem quórum no snapshot. São anteriores a 08/07/2026, ou ainda não têm participantes. | Sem anel de quórum. A coleta aparece como "Coleta em andamento". |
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
