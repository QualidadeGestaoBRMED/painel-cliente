"use client";

import { CampoBusca } from "@/src/components/cliente/cliente-busca";
import { faseDe } from "@/src/components/operacional/fases";
import { normalizeText } from "@/src/core/utils/normalize";
import { cn } from "@/src/lib/utils";
import type { OperacionalGrupo } from "@/src/types/operacional";

// Filtros do kanban operacional, numa linha: busca, grupo, tier e coordenador de conta (as fases
// são as colunas). Tier e coordenador vêm do BR NET, por grupo.
export type Filtros = {
  grupo: string;
  busca: string;
  tier: string;
  coordenador: string;
};

export const FILTROS_VAZIOS: Filtros = {
  grupo: "todos",
  busca: "",
  tier: "todos",
  coordenador: "todos",
};

// Grupo sem tier ou sem coordenador no BR NET entra em "Sem tier" / "Sem coordenador".
const SEM = "__sem__";
const tierDe = (grupo: OperacionalGrupo) => grupo.tier || SEM;
const coordenadorDe = (grupo: OperacionalGrupo) => grupo.coordenador?.nome || SEM;

// O grupo passa pelos filtros de grupo, tier e coordenador (a busca é por unidade, em filtrarUnidades).
export function grupoNoFiltro(grupo: OperacionalGrupo, filtros: Filtros) {
  return (
    (filtros.grupo === "todos" || grupo.id === filtros.grupo) &&
    (filtros.tier === "todos" || tierDe(grupo) === filtros.tier) &&
    (filtros.coordenador === "todos" || coordenadorDe(grupo) === filtros.coordenador)
  );
}

// Opções de um filtro a partir dos grupos, em ordem alfabética, com "Sem …" no fim quando houver.
function opcoesDe(grupos: OperacionalGrupo[], valorDe: (grupo: OperacionalGrupo) => string, todos: string, sem: string) {
  const valores = [...new Set(grupos.map(valorDe))].sort((a, b) => (a === SEM ? 1 : b === SEM ? -1 : a.localeCompare(b, "pt-BR")));
  return [{ id: "todos", label: todos }, ...valores.map((valor) => ({ id: valor, label: valor === SEM ? sem : valor }))];
}

// Concluídas saem do kanban: ficam na lista Concluídas. Na busca, grupo cujo nome bate traz todas
// as unidades dele; senão, só as unidades que batem.
export function filtrarUnidades(grupo: OperacionalGrupo, termo: string) {
  const grupoBate = !termo || normalizeText(grupo.nome).includes(termo) || grupo.id.includes(termo);
  return grupo.unidades.filter((unidade) => faseDe(unidade) !== "concluida" && (grupoBate || normalizeText(unidade.nome).includes(termo)));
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

// Linha de controles do kanban: busca e grupo.
export function OperacionalFiltros({
  filtros,
  onChange,
  grupos,
}: {
  filtros: Filtros;
  onChange: (filtros: Filtros) => void;
  grupos: OperacionalGrupo[];
}) {
  const mudar = <K extends keyof Filtros>(chave: K, valor: Filtros[K]) => onChange({ ...filtros, [chave]: valor });
  const ativos = filtros.busca !== "" || filtros.grupo !== "todos" || filtros.tier !== "todos" || filtros.coordenador !== "todos";
  const ordenados = [...grupos].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

  return (
    <div className="flex min-w-0 flex-nowrap items-center gap-3" role="group" aria-label="Filtros">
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
      <Seletor
        rotulo="Tier"
        valor={filtros.tier}
        padrao="todos"
        opcoes={opcoesDe(grupos, tierDe, "Todos os tiers", "Sem tier")}
        onChange={(valor) => mudar("tier", valor)}
      />
      <Seletor
        rotulo="Coordenador de conta"
        valor={filtros.coordenador}
        padrao="todos"
        opcoes={opcoesDe(grupos, coordenadorDe, "Todos os coordenadores", "Sem coordenador")}
        onChange={(valor) => mudar("coordenador", valor)}
      />
      {ativos ? (
        <button
          type="button"
          onClick={() => onChange(FILTROS_VAZIOS)}
          className="shrink-0 whitespace-nowrap text-[0.8125rem] font-medium text-primary hover:underline"
        >
          Limpar
        </button>
      ) : null}
    </div>
  );
}
