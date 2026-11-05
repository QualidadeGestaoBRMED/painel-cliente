"use client";

import { COR_FASE, ELABORACAO_LABEL, FASES, QUESTIONARIO_LABEL, faseDe } from "@/src/components/operacional/fases";
import { cn } from "@/src/lib/utils";
import type { ClienteUnidade, OperacionalFase } from "@/src/types/cliente";

export type KanbanItem = { unidade: ClienteUnidade; grupo: { id: string; nome: string } };

// Selo da fase, no topo do card. Em elaboração diz o que a ST escreve.
export function SeloFase({ fase, elaboracao }: { fase: OperacionalFase; elaboracao?: "relatorio_visita" | "aep" | null }) {
  const meta = FASES.find((item) => item.id === fase);
  if (!meta) return null;
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold", COR_FASE[meta.quem].selo)}>
      <span className={cn("h-1.5 w-1.5 rounded-full", COR_FASE[meta.quem].ponto)} aria-hidden="true" />
      {meta.label}
      {fase === "em_elaboracao" && elaboracao ? <span className="font-medium opacity-80">· {ELABORACAO_LABEL[elaboracao]}</span> : null}
    </span>
  );
}

// O que importa no cartão: o que falta acontecer (a ação da jornada) e o questionário.
// As ações da demanda (reenvio, participantes, arquivar) ficam dentro do card aberto.
function Cartao({ item, onOpen }: { item: KanbanItem; onOpen: (unidade: ClienteUnidade) => void }) {
  const { unidade, grupo } = item;
  const questionario = unidade.jornada.questionario;
  const pendencia = unidade.jornada.atividade?.etiqueta;
  return (
    <li className="group relative rounded-lg border border-border bg-card shadow-sm transition-colors hover:border-primary/50">
      <button
        type="button"
        onClick={() => onOpen(unidade)}
        className="block w-full rounded-lg p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="block truncate font-display text-sm font-semibold" title={unidade.nome}>
          {unidade.nome}
        </span>
        <span className="block truncate text-xs text-muted-foreground" title={grupo.nome}>
          {grupo.nome}
        </span>
        <span className="mt-2 block text-xs leading-snug">{pendencia ?? unidade.jornada.acao}</span>
        <span className="mt-2 flex flex-wrap gap-1.5">
          {questionario ? (
            <span className="rounded-full bg-muted px-2 py-0.5 text-[0.6875rem] font-medium text-muted-foreground">
              Questionário: {QUESTIONARIO_LABEL[questionario]}
            </span>
          ) : null}
          {unidade.jornada.entrega.tipo === "prevista" ? (
            <span className="rounded-full bg-muted px-2 py-0.5 text-[0.6875rem] font-medium text-muted-foreground">
              {unidade.jornada.entrega.label}
            </span>
          ) : null}
        </span>
      </button>
    </li>
  );
}

// Kanban do operacional: uma coluna por fase, na ordem do processo. Concluídas ficam fora (lista própria).
export function OperacionalKanban({
  itens,
  filtros,
  onOpen,
}: {
  itens: KanbanItem[];
  filtros: React.ReactNode;
  onOpen: (unidade: ClienteUnidade) => void;
}) {
  const collator = new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true });
  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm" aria-label="Kanban das fases">
      <div className="border-b border-border px-5 py-3 sm:px-6">{filtros}</div>
      <div className="bg-muted/30">
        {/* As seis fases cabem na largura da tela, sem rolagem lateral; em telas menores quebram em linhas. */}
        <ol className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-3 xl:grid-cols-6 xl:gap-2.5 xl:p-4">
          {FASES.map((fase) => {
            const daFase = itens
              .filter((item) => faseDe(item.unidade) === fase.id)
              .sort((a, b) => collator.compare(a.grupo.nome, b.grupo.nome) || collator.compare(a.unidade.nome, b.unidade.nome));
            return (
              <li key={fase.id} className="flex min-w-0 flex-col rounded-xl bg-muted/60">
                <header className="flex items-center gap-2 px-3 pb-2 pt-3">
                  <span className={cn("h-2.5 w-2.5 rounded-full", COR_FASE[fase.quem].ponto)} aria-hidden="true" />
                  <span className="truncate font-display text-sm font-semibold">{fase.label}</span>
                  <span className="ml-auto rounded-full bg-card px-2 text-xs font-semibold tabular-nums text-muted-foreground">{daFase.length}</span>
                </header>
                <p className="px-3 pb-2 text-[0.6875rem] text-muted-foreground">{fase.descricao}</p>
                <ul className="flex max-h-[65vh] flex-col gap-2 overflow-y-auto px-2 pb-3">
                  {daFase.length === 0 ? (
                    <li className="rounded-lg border border-dashed border-border px-3 py-6 text-center text-xs text-muted-foreground">
                      Nenhuma demanda
                    </li>
                  ) : (
                    daFase.map((item) => <Cartao key={item.unidade.id} item={item} onOpen={onOpen} />)
                  )}
                </ul>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
