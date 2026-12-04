"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { Check, ChevronDown, Search } from "lucide-react";

import { normalizeText } from "@/src/compartilhado/normalize";
import { cn } from "@/src/compartilhado/utils";

type Grupo = { id: string; nome: string };

const NAO_LIBERADO = / \(não liberado\)$/;

// Troca de grupo da equipe BR MED, no topo. Fechado, parece só o nome da empresa na faixa; aberto, uma
// lista com busca (o super admin vê todos os grupos do BR NET). "Não liberado" aparece só na lista.
export function GrupoSeletorTopo({ grupos, grupoId, onChange }: { grupos: Grupo[]; grupoId: string | null; onChange: (id: string) => void }) {
  const [aberto, setAberto] = useState(false);
  const [busca, setBusca] = useState("");
  const [ativo, setAtivo] = useState(0);
  const raiz = useRef<HTMLDivElement>(null);
  const lista = useRef<HTMLUListElement>(null);

  const itens = useMemo(() => {
    const termo = normalizeText(busca);
    return grupos
      .map((grupo) => ({ id: grupo.id, nome: grupo.nome.replace(NAO_LIBERADO, ""), liberado: !NAO_LIBERADO.test(grupo.nome) }))
      .filter((grupo) => !termo || normalizeText(grupo.nome).includes(termo));
  }, [grupos, busca]);

  const atual = grupos.find((grupo) => grupo.id === grupoId)?.nome.replace(NAO_LIBERADO, "") ?? "";

  // Fecha ao clicar fora.
  useEffect(() => {
    if (!aberto) return;
    const fora = (evento: MouseEvent) => {
      if (!raiz.current?.contains(evento.target as Node)) setAberto(false);
    };
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, [aberto]);

  // Ao abrir, começa no grupo atual.
  useEffect(() => {
    if (!aberto) return;
    setBusca("");
    setAtivo(Math.max(0, grupos.findIndex((grupo) => grupo.id === grupoId)));
  }, [aberto, grupos, grupoId]);

  useEffect(() => {
    lista.current?.querySelector<HTMLElement>(`[data-indice="${ativo}"]`)?.scrollIntoView({ block: "nearest" });
  }, [ativo, aberto]);

  const escolher = (id: string) => {
    setAberto(false);
    if (id !== grupoId) onChange(id);
  };

  const teclas = (evento: React.KeyboardEvent) => {
    if (evento.key === "ArrowDown") {
      evento.preventDefault();
      setAtivo((i) => Math.min(itens.length - 1, i + 1));
    } else if (evento.key === "ArrowUp") {
      evento.preventDefault();
      setAtivo((i) => Math.max(0, i - 1));
    } else if (evento.key === "Enter" && itens[ativo]) {
      evento.preventDefault();
      escolher(itens[ativo].id);
    } else if (evento.key === "Escape") {
      setAberto(false);
    }
  };

  if (grupos.length < 2) return null;

  return (
    <div ref={raiz} className="relative min-w-0">
      <button
        type="button"
        onClick={() => setAberto((valor) => !valor)}
        aria-haspopup="listbox"
        aria-expanded={aberto}
        aria-label="Trocar de grupo"
        className="flex max-w-[24rem] items-center gap-1.5 border-l border-white/25 pl-4 text-[0.8125rem] text-white/85 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
      >
        <span className="truncate">{atual}</span>
        <ChevronDown className={cn("h-3.5 w-3.5 shrink-0 opacity-50 transition-transform", aberto && "rotate-180")} aria-hidden="true" />
      </button>

      {aberto ? (
        <div className="absolute left-2 top-[calc(100%+0.75rem)] z-50 w-[26rem] overflow-hidden rounded-xl border border-[#DFE0E2] bg-white text-[#193B4F] shadow-[0_12px_32px_rgba(25,59,79,0.18)]">
          <div className="flex items-center gap-2 border-b border-[#EFEFEF] px-3">
            <Search className="h-4 w-4 shrink-0 text-[#9EA2A3]" aria-hidden="true" />
            <input
              autoFocus
              value={busca}
              onChange={(evento) => {
                setBusca(evento.target.value);
                setAtivo(0);
              }}
              onKeyDown={teclas}
              placeholder="Buscar grupo"
              aria-label="Buscar grupo"
              className="h-10 w-full bg-transparent text-[0.8125rem] outline-none placeholder:text-[#9EA2A3]"
            />
          </div>
          <ul ref={lista} role="listbox" aria-label="Grupos" className="max-h-80 overflow-y-auto py-1">
            {itens.length === 0 ? <li className="px-3 py-2.5 text-[0.8125rem] text-[#767A7B]">Nenhum grupo encontrado.</li> : null}
            {itens.map((grupo, indice) => (
              <li
                key={grupo.id}
                role="option"
                aria-selected={grupo.id === grupoId}
                data-indice={indice}
                onMouseEnter={() => setAtivo(indice)}
                onClick={() => escolher(grupo.id)}
                className={cn("flex cursor-pointer items-center gap-2 px-3 py-2 text-[0.8125rem]", indice === ativo && "bg-[#F2F8FB]")}
              >
                <Check className={cn("h-3.5 w-3.5 shrink-0 text-[#007891]", grupo.id !== grupoId && "invisible")} aria-hidden="true" />
                <span className={cn("min-w-0 flex-1 truncate", grupo.id === grupoId && "font-medium")}>{grupo.nome}</span>
                {!grupo.liberado ? (
                  <span className="shrink-0 rounded bg-[#F3F3F3] px-1.5 py-0.5 text-[0.6875rem] text-[#767A7B]">não liberado</span>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
