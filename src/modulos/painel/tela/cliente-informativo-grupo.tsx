"use client";

import { proximaAcaoDoGrupo, resumoDoGrupo, sinteseDoGrupo, type PendenciaDoGrupo } from "@/src/modulos/painel/dominio/informativo-grupo";
import { COR_RESPONSAVEL } from "@/src/modulos/painel/tela/cliente-jornada-informativo";
import { EtiquetaResponsavel, diasDesde } from "@/src/modulos/painel/tela/cliente-jornada-ui";
import { Contagem } from "@/src/modulos/painel/tela/cliente-motion";
import { Fio, Kicker, Kpi, Secao } from "@/src/modulos/painel/tela/cliente-pesquisa-visao";
import { FolhaDoInformativo } from "@/src/modulos/painel/tela/cliente-relatorio";
import type { ClienteJornada, ClienteUnidade } from "@/src/modulos/painel/tipos";

// Na lista de pendências, as mais antigas primeiro; o resto vira "e mais N", para a folha não crescer.
const MAXIMO_POR_LISTA = 5;

// As cinco etapas da AEP em bolinhas, na cor de quem está com elas (cinza enquanto não começaram).
function Etapas({ jornada }: { jornada: ClienteJornada }) {
  return (
    <span className="flex w-[3.75rem] gap-1" aria-hidden="true">
      {jornada.etapas.map((etapa) => (
        <i
          key={etapa.id}
          className="h-2 w-2 rounded-full"
          style={{
            background: etapa.status === "pendente" ? "hsl(var(--border))" : COR_RESPONSAVEL[etapa.responsavel],
            opacity: etapa.status === "atual" ? 0.55 : 1,
          }}
        />
      ))}
    </span>
  );
}

function ListaDePendencias({ titulo, itens, detalhe }: { titulo: string; itens: PendenciaDoGrupo[]; detalhe: (item: PendenciaDoGrupo) => string }) {
  if (itens.length === 0) return null;
  const visiveis = itens.slice(0, MAXIMO_POR_LISTA);
  return (
    <div>
      <Kicker className="text-foreground">
        {titulo} ({itens.length})
      </Kicker>
      <ul className="mt-3">
        {visiveis.map((item) => (
          <li key={item.unidade.id} className="flex items-baseline justify-between gap-4 border-t border-border py-2.5 text-sm">
            <span className="min-w-0 truncate font-medium">{item.unidade.nome}</span>
            <span className="shrink-0 text-xs text-muted-foreground">{detalhe(item)}</span>
          </li>
        ))}
      </ul>
      {itens.length > visiveis.length ? (
        <p className="border-t border-border pt-2.5 text-xs text-muted-foreground">e mais {itens.length - visiveis.length}</p>
      ) : null}
    </div>
  );
}

const ha = (desde: string | null) => {
  const dias = diasDesde(desde);
  return dias === null ? "" : dias === 0 ? "desde hoje" : `há ${dias} ${dias === 1 ? "dia" : "dias"}`;
};

// Informativo executivo do grupo (botão "Informativo" no topo): o contrato numa folha só, no mesmo
// desenho do informativo da unidade. Síntese, onde está cada unidade e o que depende do cliente.
export function ClienteInformativoGrupo({ unidades, grupo, onClose }: { unidades: ClienteUnidade[]; grupo: string; onClose: () => void }) {
  const resumo = resumoDoGrupo(unidades);
  const frase = sinteseDoGrupo(resumo);
  const acao = proximaAcaoDoGrupo(resumo);
  const percentualEntregue = resumo.total > 0 ? Math.round((resumo.entregues / resumo.total) * 100) : 0;
  const pendencias = resumo.visitas.length + resumo.questionarios.length;

  return (
    <FolhaDoInformativo
      titulo="Informativo executivo"
      destaque={grupo}
      descricao="O andamento das AEPs de todas as unidades do contrato e o que depende de você para seguir."
      grupo={grupo}
      rodape="Informativo executivo"
      onClose={onClose}
    >
      <article className="bg-card px-6 py-10 shadow-[0_24px_60px_-40px_rgba(25,59,79,0.35)] sm:px-12 sm:py-12 print:shadow-none">
        <Secao kicker="Síntese" titulo={frase} lead={frase.lead} nota="Números do contrato inteiro, atualizados a cada 30 minutos.">
          <div className="mt-10 grid gap-x-14 gap-y-9 md:grid-cols-2">
            <Kpi
              valor={<Contagem valor={percentualEntregue} sufixo="%" />}
              label="AEPs entregues"
              descricao={`${resumo.entregues} de ${resumo.total} ${resumo.total === 1 ? "unidade" : "unidades"} do contrato.`}
            />
            <Kpi
              valor={<Contagem valor={resumo.comVoce + resumo.comBrmed} />}
              label="Em andamento"
              descricao={`${resumo.comVoce} com você · ${resumo.comBrmed} com a BR MED.`}
            />
            <Kpi
              valor={<Contagem valor={pendencias} />}
              label="Pendências suas"
              descricao={
                resumo.maisAntigaDias !== null
                  ? `A mais antiga espera há ${resumo.maisAntigaDias} ${resumo.maisAntigaDias === 1 ? "dia" : "dias"}.`
                  : "Nada depende de você agora."
              }
            />
            <Kpi
              valor={
                <>
                  <Contagem valor={resumo.comQuorum} />
                  <span className="text-2xl text-muted-foreground">/{resumo.emColeta}</span>
                </>
              }
              label="Questionários com quórum"
              descricao={resumo.emColeta > 0 ? "Entre os questionários em coleta agora." : "Nenhum questionário em coleta agora."}
            />
          </div>
        </Secao>

        <Fio />
        <Secao
          kicker="Unidades"
          titulo={{ texto: "Onde está cada", destaque: "AEP" }}
          lead="Primeiro as que dependem de você, depois as que estão com a BR MED."
          nota="As bolinhas são as etapas da AEP: solicitação, visita técnica, questionário, elaboração e entrega."
        >
          <ul className="mt-8">
            {resumo.unidades.map((unidade) => (
              <li
                key={unidade.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-1 border-t border-border py-3 last:border-b sm:grid-cols-[minmax(0,14rem)_auto_minmax(0,1fr)_auto]"
              >
                <span className="truncate font-display text-[0.90625rem] font-medium" title={unidade.nome}>
                  {unidade.nome}
                </span>
                <span className="order-last col-span-2 sm:order-none sm:col-span-1">
                  <Etapas jornada={unidade.jornada} />
                </span>
                <span className="hidden truncate text-[0.8125rem] text-muted-foreground sm:block">{unidade.jornada.acao}</span>
                <EtiquetaResponsavel jornada={unidade.jornada} className="justify-self-end" />
              </li>
            ))}
          </ul>
        </Secao>

        {pendencias > 0 ? (
          <>
            <Fio />
            <Secao
              kicker="Pendências"
              titulo={{ texto: "O que depende", destaque: "de você" }}
              lead="Enquanto estas ações estiverem em aberto, as unidades não avançam."
            >
              <div className="mt-8 grid gap-x-14 gap-y-8 md:grid-cols-2">
                <ListaDePendencias titulo="Agendar a visita técnica" itens={resumo.visitas} detalhe={(item) => ha(item.desde)} />
                <ListaDePendencias
                  titulo="Fechar o quórum"
                  itens={resumo.questionarios}
                  detalhe={(item) =>
                    item.percentual !== null && item.faltam !== null
                      ? `${item.percentual}% · faltam ${item.faltam} ${item.faltam === 1 ? "resposta" : "respostas"}`
                      : ha(item.desde)
                  }
                />
              </div>
            </Secao>
          </>
        ) : null}

        <div className="mt-14 bg-muted/60 px-6 py-8 sm:px-10">
          <Kicker className="text-foreground">Próxima ação</Kicker>
          <p className="mt-3 max-w-2xl font-display text-lg leading-normal text-foreground">
            {acao.texto} <b className="font-semibold">{acao.destaque}</b>
          </p>
        </div>
      </article>
    </FolhaDoInformativo>
  );
}
