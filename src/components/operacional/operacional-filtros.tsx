"use client";

import { Columns3, Rows3 } from "lucide-react";

import { CampoBusca } from "@/src/components/cliente/cliente-busca";
import { COR_FASE, FASES, faseDe } from "@/src/components/operacional/fases";
import { normalizeText } from "@/src/core/utils/normalize";
import { cn } from "@/src/lib/utils";
import type { OperacionalFase } from "@/src/types/cliente";
import type { OperacionalGrupo } from "@/src/types/operacional";

// Filtros do painel operacional: uma linha só, a mesma para a matriz e para o kanban.
export type Filtros = {
  grupo: string;
  busca: string;
  fase: OperacionalFase | "todas";
};

export type Visao = "matriz" | "kanban";

export const FILTROS_VAZIOS: Filtros = {
  grupo: "todos",
  busca: "",
  fase: "todas",
};

// Concluídas saem da matriz e do kanban: ficam na lista Concluídas. `semFase` ignora o filtro de fase
// (o kanban já separa por fase; as contagens do filtro também).
export function filtrarUnidades(grupo: OperacionalGrupo, filtros: Filtros, termo: string, { semFase = false } = {}) {
  const grupoBate = !termo || normalizeText(grupo.nome).includes(termo) || grupo.id.includes(termo);
  return grupo.unidades.filter((unidade) => {
    const fase = faseDe(unidade);
    return (
      fase !== "concluida" &&
      (grupoBate || normalizeText(unidade.nome).includes(termo)) &&
      (semFase || filtros.fase === "todas" || fase === filtros.fase)
    );
  });
}

// Seletor compacto; com filtro aplicado fica na cor primária, para ver de relance o que está filtrado.
function Seletor<T extends string>({
  rotulo,
  valor,
  padrao,
  opcoes,
  onChange,
}: {
  rotulo: string;
  valor: T;
  padrao: T;
  opcoes: ReadonlyArray<{ id: T; label: string }>;
  onChange: (valor: T) => void;
}) {
  const ativo = valor !== padrao;
  return (
    <select
      aria-label={rotulo}
      value={valor}
      onChange={(event) => onChange(event.target.value as T)}
      className={cn(
        "h-9 w-40 shrink-0 truncate rounded-md border bg-card pl-3 pr-8 text-[0.8125rem] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        ativo ? "border-primary bg-primary/5 text-primary" : "border-input text-foreground",
      )}
    >
      {opcoes.map((opcao) => (
        <option key={opcao.id} value={opcao.id}>
          {opcao.label}
        </option>
      ))}
    </select>
  );
}

// Matriz ou kanban: o mesmo recorte, dois desenhos.
function AlternarVisao({ visao, onVisao }: { visao: Visao; onVisao: (visao: Visao) => void }) {
  const opcoes = [
    { id: "matriz" as const, label: "Matriz", Icone: Rows3 },
    { id: "kanban" as const, label: "Kanban", Icone: Columns3 },
  ];
  return (
    <div className="inline-flex shrink-0 rounded-lg bg-muted p-1" role="group" aria-label="Visualização">
      {opcoes.map(({ id, label, Icone }) => (
        <button
          key={id}
          type="button"
          aria-pressed={visao === id}
          onClick={() => onVisao(id)}
          title={label}
          className={cn(
            "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[0.8125rem] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            visao === id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
          )}
        >
          <Icone className="h-4 w-4" />
          {label}
        </button>
      ))}
    </div>
  );
}

// Linha de controles: visualização, busca e grupo. A fase fica na faixa de baixo (FaixaFases).
export function OperacionalFiltros({
  filtros,
  onChange,
  grupos,
  visao,
  onVisao,
}: {
  filtros: Filtros;
  onChange: (filtros: Filtros) => void;
  grupos: OperacionalGrupo[];
  visao: Visao;
  onVisao: (visao: Visao) => void;
}) {
  const mudar = <K extends keyof Filtros>(chave: K, valor: Filtros[K]) => onChange({ ...filtros, [chave]: valor });
  const ativos = filtros.busca !== "" || filtros.grupo !== "todos";
  const ordenados = [...grupos].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

  return (
    <div className="flex min-w-0 flex-nowrap items-center gap-3" role="group" aria-label="Filtros">
      <AlternarVisao visao={visao} onVisao={onVisao} />
      <span className="h-6 w-px shrink-0 bg-border" aria-hidden="true" />
      <CampoBusca
        valor={filtros.busca}
        onChange={(valor) => mudar("busca", valor)}
        placeholder="Buscar grupo ou unidade"
        className="min-w-[14rem] max-w-[26rem] flex-1 [&_input]:h-9 [&_input]:text-[0.8125rem]"
      />
      <Seletor
        rotulo="Grupo"
        valor={filtros.grupo}
        padrao="todos"
        opcoes={[{ id: "todos", label: "Todos os grupos" }, ...ordenados.map((grupo) => ({ id: grupo.id, label: grupo.nome }))]}
        onChange={(valor) => mudar("grupo", valor)}
      />
      {ativos ? (
        <button
          type="button"
          onClick={() => onChange({ ...filtros, busca: "", grupo: "todos" })}
          className="shrink-0 whitespace-nowrap text-[0.8125rem] font-medium text-primary hover:underline"
        >
          Limpar
        </button>
      ) : null}
    </div>
  );
}

// Faixa de fases da matriz: escolhe uma fase (ou todas) e mostra quantas demandas há em cada uma.
export function FaixaFases({
  valor,
  onChange,
  contagem,
}: {
  valor: Filtros["fase"];
  onChange: (fase: Filtros["fase"]) => void;
  contagem: Record<string, number>;
}) {
  const total = FASES.reduce((soma, fase) => soma + (contagem[fase.id] ?? 0), 0);
  const pilula = (ativa: boolean) =>
    cn(
      "inline-flex h-8 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-3 text-[0.8125rem] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
      ativa ? "border-foreground bg-foreground text-background" : "border-border bg-card text-foreground hover:bg-muted",
    );
  const numero = (ativa: boolean) => cn("tabular-nums", ativa ? "text-background/70" : "text-muted-foreground");
  return (
    <div className="flex flex-nowrap items-center gap-2" role="group" aria-label="Fase">
      <button type="button" aria-pressed={valor === "todas"} onClick={() => onChange("todas")} className={pilula(valor === "todas")}>
        Todas <span className={numero(valor === "todas")}>{total}</span>
      </button>
      {FASES.map((fase) => {
        const ativa = valor === fase.id;
        return (
          <button key={fase.id} type="button" aria-pressed={ativa} onClick={() => onChange(fase.id)} className={pilula(ativa)} title={fase.descricao}>
            <span className={cn("h-2 w-2 rounded-full", COR_FASE[fase.quem].ponto)} aria-hidden="true" />
            {fase.label}
            <span className={numero(ativa)}>{contagem[fase.id] ?? 0}</span>
          </button>
        );
      })}
    </div>
  );
}
