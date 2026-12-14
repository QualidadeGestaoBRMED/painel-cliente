"use client";

import { useEffect, useMemo, useState } from "react";

import { FileDown, LayoutDashboard, Users, X } from "lucide-react";

import { AvaliacaoGeral } from "@/src/modulos/painel/tela/cliente-avaliacao-geral";
import { EtiquetaResponsavel } from "@/src/modulos/painel/tela/cliente-jornada-ui";
import { ClienteParticipantes } from "@/src/modulos/painel/tela/cliente-participantes";
import { ClienteRelatorio } from "@/src/modulos/painel/tela/cliente-relatorio";
import { formatData, pesquisasDaUnidade } from "@/src/modulos/painel/tela/cliente-status";
import { useUnidadeComUltimoEnvio } from "@/src/modulos/painel/tela/use-ultimo-envio";
import { Button } from "@/src/compartilhado/ui/button";
import { cn } from "@/src/compartilhado/utils";
import type { ClienteUnidade } from "@/src/modulos/painel/tipos";

export type DetalheAba = "geral" | "participantes";

export function ClienteUnidadeDetalhe({
  unidade: base,
  grupo,
  abaInicial = "geral",
  verParticipantes,
  onClose,
}: {
  unidade: ClienteUnidade | null;
  grupo: string;
  abaInicial?: DetalheAba;
  // Perfil sem a funcionalidade Participantes: a aba e tudo que leva a ela somem.
  verParticipantes: boolean;
  onClose: () => void;
}) {
  const unidade = useUnidadeComUltimoEnvio(base);
  const pesquisas = useMemo(() => (unidade ? pesquisasDaUnidade(unidade) : []), [unidade]);
  const [selecionada, setSelecionada] = useState(0);
  const [aba, setAba] = useState<DetalheAba>(abaInicial);
  const [relatorio, setRelatorio] = useState(false);

  useEffect(() => {
    setSelecionada(0);
    setAba(abaInicial);
    setRelatorio(false);
  }, [base, abaInicial]);

  useEffect(() => {
    if (!base) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [base, onClose]);

  if (!unidade) return null;

  const atual = pesquisas[Math.min(selecionada, pesquisas.length - 1)] ?? null;
  const abaAtiva = atual && verParticipantes ? aba : "geral";

  return (
    <div
      className="fixed inset-x-0 bottom-0 top-14 z-40 flex animate-fade-in items-center justify-center bg-foreground/20 p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        data-modal-unidade
        aria-modal="true"
        aria-label={`Avaliação de ${unidade.nome}`}
        className="h-full w-full animate-dialog-in overflow-y-auto overscroll-contain bg-[#fafbfb] text-card-foreground shadow-lg motion-reduce:animate-none sm:h-auto sm:max-h-[min(94vh,calc(100dvh-5rem))] sm:max-w-[76rem] sm:rounded-xl sm:border sm:border-border"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="sticky top-0 z-20 border-b border-border bg-card px-4 pt-3 sm:px-8 sm:pt-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="max-w-full truncate font-display text-lg font-semibold leading-tight sm:overflow-visible sm:whitespace-normal sm:text-[1.375rem] sm:leading-7">
                  {unidade.nome}
                </h2>
                <EtiquetaResponsavel jornada={unidade.jornada} />
              </div>
              <p className="mt-1 flex flex-wrap items-center gap-x-1 gap-y-1 text-xs text-muted-foreground sm:mt-0.5 sm:block sm:text-sm">
                <span className="hidden sm:inline">{grupo}</span>
                {/* "Pesquisa X · data" não quebra no meio no celular. */}
                <span className="whitespace-nowrap sm:whitespace-normal">
                  {atual ? (
                    <>
                      <span className="hidden sm:inline">{" · "}</span>
                      Pesquisa {atual.servico.sigla}
                    </>
                  ) : null}
                  {atual?.pesquisa.inicioColeta ? (
                    <>
                      {" · "}
                      <span className="hidden sm:inline">aberta em </span>
                      {formatData(atual.pesquisa.inicioColeta)}
                    </>
                  ) : null}
                </span>
              </p>
            </div>
            <div className="-mr-2 flex shrink-0 items-center gap-1 sm:mr-0">
              {atual ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setRelatorio(true)}
                  data-tour="modal-exportar"
                  aria-label="Exportar informativo"
                  title="Exportar informativo"
                  className="h-9 w-9 border-primary px-0 text-primary hover:bg-primary/10 hover:text-primary sm:h-9 sm:w-auto sm:px-3.5"
                >
                  <FileDown className="h-4 w-4" />
                  <span className="hidden sm:inline">Exportar informativo</span>
                </Button>
              ) : null}
              <Button variant="ghost" size="icon" onClick={onClose} aria-label="Fechar detalhes">
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <div className="mt-2 flex flex-wrap items-end justify-between gap-3 sm:mt-3">
            {/* Só a visão geral: sem abas (e o guia pula o passo delas). */}
            {verParticipantes ? (
              <div data-tour="modal-abas" role="tablist" aria-label="Conteúdo" className="-mb-px flex w-full gap-0 sm:w-auto sm:gap-6">
                {(
                  [
                    { id: "geral", label: "Visão geral", icon: LayoutDashboard },
                    { id: "participantes", label: "Participantes", icon: Users },
                  ] as const
                ).map((item) => {
                  const ativa = abaAtiva === item.id;
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={ativa}
                      disabled={item.id === "participantes" && !atual}
                      onClick={() => setAba(item.id)}
                      className={cn(
                        "inline-flex flex-1 items-center justify-center gap-2 border-b-2 pb-2.5 text-sm font-medium transition-colors focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40 sm:flex-none sm:justify-start sm:pb-3",
                        ativa ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </button>
                  );
                })}
              </div>
            ) : (
              <span />
            )}
            {pesquisas.length > 1 ? (
              <div role="tablist" aria-label="Pesquisa" className="mb-2.5 inline-flex rounded-md border border-border bg-muted/40 p-0.5">
                {pesquisas.map((item, index) => (
                  <button
                    key={item.servico.tipo}
                    type="button"
                    role="tab"
                    aria-selected={index === selecionada}
                    onClick={() => setSelecionada(index)}
                    className={cn(
                      "rounded px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                      index === selecionada ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    Pesquisa {item.servico.sigla}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </header>

        <div
          key={`${abaAtiva}-${selecionada}`}
          className="animate-fade-in-up space-y-4 p-3 pb-[max(1rem,env(safe-area-inset-bottom))] motion-reduce:animate-none sm:p-8"
        >
          {atual && abaAtiva === "participantes" ? (
            <ClienteParticipantes pesquisaId={atual.pesquisa.id} coletaAberta={atual.pesquisa.coletaAberta} />
          ) : (
            <AvaliacaoGeral unidade={unidade} onParticipantes={verParticipantes ? () => setAba("participantes") : undefined} />
          )}
        </div>
            </div>
      {relatorio && atual ? (
        <ClienteRelatorio
          pesquisa={atual.pesquisa}
          jornada={unidade.jornada}
          unidade={unidade.nome}
          grupo={grupo}
          sigla={atual.servico.sigla}
          onClose={() => setRelatorio(false)}
        />
      ) : null}
    </div>
  );
}
