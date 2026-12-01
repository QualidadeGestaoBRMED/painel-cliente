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
| G2 | A unidade é o card raiz do Pipefy, e não a empresa do BR NET (o snapshot não tem `empresa_id`). | Cada demanda nova da mesma empresa vira outra unidade: 58 unidades aparecem repetidas no mesmo grupo. O acesso por unidade é gravado pelo **nome** da unidade, para valer para todas as demandas dela. Se a empresa for renomeada no BR NET, o acesso para de valer. | `empresa_id` no snapshot (G1). Com ele, o acesso passa a ser gravado pelo id. |
| G3 | O snapshot tem dados de teste ("GRUPO TESTE"). | O grupo aparece na lista de grupos da aba Admin. | Filtrar no sync, ou arquivar os cards de teste. |
| G4 | O login é Google. | O cliente só entra se o e-mail cadastrado tiver conta Google (Gmail ou Workspace). | Login do BR NET, ou link mágico por e-mail. |

## 2. Atualização

| Código | Lacuna | Efeito no painel | Como resolver |
|---|---|---|---|
| A1 | O snapshot estava com mais de 12 horas de atraso: última gravação às 06:52 UTC, conferida às 19:14 UTC de 01/12/2026. O workflow `sync-dashboard.yml` deveria rodar a cada 30 minutos. | A home, a matriz e as pendências mostram o Pipefy de horas atrás. O quórum ao abrir a unidade e o sino vêm do COPSOQ ao vivo. | Ver as execuções do workflow no GitHub. Mostrar ao cliente a data de atualização (`painel.atualizadoEm` já chega à tela). |
| A2 | Mesmo funcionando, o snapshot atualiza no máximo a cada 30 minutos. | Uma mudança de fase no Pipefy leva até 30 minutos para chegar ao cliente. | Aceitar no MVP. |

## 3. Datas da jornada

| Código | Evento | O que o snapshot tem | Efeito no painel |
|---|---|---|---|
| L14 | Início programado | Nada. Só a entrada na triagem. | Unidade não iniciada mostra "A iniciar", sem data. |
| L1 | Datas da visita enviadas ao cliente | Nada. A ST combina por fora, e o card só muda de fase. | Evento sem data. |
| L2 | Cliente escolheu a data da visita | Nada. | Evento sem data. |
| L3 | Data planejada da visita | `diaVisitaPlanejada` está vazio em **823 de 823** linhas. `visitaTecnica` está preenchido em 371 de 823. | 222 unidades têm a visita concluída sem data. Em 127, a visita está em andamento sem data e aparece como **pendência do cliente** ("Agendar visita"), mesmo que a data já tenha sido combinada por fora. |
| L4 | Lembretes e reenvios aos colaboradores | Não está no snapshot. Vem do COPSOQ (último envio na lista de participantes). | Resolvido quando a pesquisa tem participantes no COPSOQ. Pesquisas antigas ficam sem data. |
| L5 | Datas da apresentação enviadas | Nada. | Evento sem data. |
| L6 | Cliente escolheu ou remarcou a apresentação | `dataApresentacao` em 107 de 823 linhas. Remarcar sobrescreve o valor. | Apresentação em andamento sem data vira pendência "Agendar apresentação". |
| L7 | Entrega prevista | `entregaPrevistaAep` em 253 de 823 linhas. O campo não muda quando o prazo passa. | 38 unidades com a BR MED estão sem previsão ("Em definição"). 7 estão com a previsão vencida ("Nova previsão em breve"). |
| L8 | Data da entrega | Data da apresentação ou fim da última etapa. | 150 das 247 unidades concluídas não têm data de entrega. |
| L9 | Quórum atingido | O snapshot sabe quando o card saiu de "Em pesquisa", e não quando o quórum bateu. O COPSOQ tem `quorum_reached_at`, mas só para as avaliações registradas. | 164 unidades estão com o quórum atingido sem data. O sino só avisa o quórum que tem data. |
| L17 | Laudo da pesquisa anexado | O sync atual não grava `laudoAnexado`. | A etapa "Relatório da pesquisa" só conclui quando o card entra em Finalizado. |

## 4. Pesquisa e serviço

| Código | Lacuna | Efeito no painel |
|---|---|---|
| Q1 | 127 pesquisas sem quórum no snapshot. São anteriores a 08/07/2026, ou ainda não têm participantes. | Sem anel de quórum. A coleta aparece como "Coleta em andamento". |
| Q2 | 192 coletas abertas há mais de 90 dias, incluindo pesquisas que nunca fecharam no Pipefy. | Contam como pendência do cliente ("Engajar participantes"), e a "mais antiga" passa de 200 dias. |
| Q3 | 46 unidades com AEP sem pesquisa ligada no Pipefy. | Sem a coluna de questionário e sem a aba de participantes. |
| Q4 | 20 unidades com serviço "OUTROS" (em definição) e 1 sem serviço. | Aparecem como "Escopo em definição". |

## 5. O que não existe nesta versão

Estes recursos dependiam do backend (Jornada) ou do operacional e saíram do MVP:

- **Escolher a data** da visita ou da apresentação no painel. O cliente vê "a BR MED combina a data com você".
- **Solicitar avaliação** e acompanhar as solicitações.
- **Gerir participantes** (cadastrar, editar, desativar, reenviar o convite). A aba fica só de leitura. Isso continua no painel-copsoq.
- **Estado do processamento no COPSOQ** (processando, falha ao criar ou disparar a pesquisa). A Jornada mostrava; o snapshot não tem.
- **Notificação por e-mail.** O aviso de quórum atingido fica só no sino do painel. E-mail precisa de um provedor configurado.
