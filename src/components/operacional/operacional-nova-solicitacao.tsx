"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";

import { useRouter } from "next/navigation";

import { Loader2, Plus, X } from "lucide-react";

import { CampoBusca } from "@/src/components/cliente/cliente-busca";
import { Button } from "@/src/components/ui/button";
import { normalizeText } from "@/src/core/utils/normalize";

type Grupo = { id: string; name: string };

const MAX_LISTADOS = 50;

// O suporte abre uma solicitação em nome do cliente: escolhe o grupo do BR NET aqui e preenche o
// mesmo formulário que o cliente usa (unidade, quadro de ativos, datas), em modo operacional.
export function NovaSolicitacao() {
  const router = useRouter();
  const [aberta, setAberta] = useState(false);
  const [grupos, setGrupos] = useState<Grupo[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  const termo = normalizeText(useDeferredValue(busca));

  useEffect(() => {
    if (!aberta || grupos) return;
    fetch("/api/operacional/grupos", { cache: "no-store" })
      .then(async (response) => {
        const dados = await response.json().catch(() => null);
        if (!response.ok || !Array.isArray(dados)) throw new Error(dados?.error ?? "Não foi possível carregar os grupos.");
        setGrupos(dados);
      })
      .catch((error: Error) => setErro(error.message));
  }, [aberta, grupos]);

  useEffect(() => {
    if (!aberta) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setAberta(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [aberta]);

  const encontrados = useMemo(
    () => (grupos ?? []).filter((grupo) => !termo || normalizeText(grupo.name).includes(termo) || grupo.id.includes(termo)),
    [grupos, termo],
  );

  const escolher = (grupo: Grupo) => {
    const params = new URLSearchParams({ grupo: grupo.id, nome: grupo.name, origem: "operacional" });
    router.push(`/solicitar?${params}`);
  };

  return (
    <>
      <Button className="h-10" onClick={() => setAberta(true)}>
        <Plus className="h-4 w-4" />
        Nova solicitação
      </Button>
      {aberta ? (
        <div
          className="fixed inset-0 z-50 flex animate-fade-in items-start justify-center bg-foreground/40 p-4 pt-[10vh]"
          onClick={() => setAberta(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="nova-solicitacao-titulo"
            onClick={(event) => event.stopPropagation()}
            className="flex max-h-[75vh] w-full max-w-lg animate-modal-pop flex-col overflow-hidden rounded-2xl bg-card shadow-xl motion-reduce:animate-none"
          >
            <header className="flex items-start gap-3 border-b border-border px-6 pb-4 pt-5">
              <div className="flex-1">
                <h2 id="nova-solicitacao-titulo" className="font-display text-xl font-semibold">
                  Nova solicitação
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">Escolha o grupo do cliente no BR NET.</p>
              </div>
              <Button type="button" variant="ghost" size="icon" onClick={() => setAberta(false)} aria-label="Fechar">
                <X className="h-4 w-4" />
              </Button>
            </header>
            <div className="border-b border-border px-6 py-3">
              <CampoBusca valor={busca} onChange={setBusca} placeholder="Nome ou id do grupo" className="max-w-none" />
            </div>
            <div className="flex-1 overflow-y-auto">
              {erro ? (
                <p className="px-6 py-8 text-center text-sm text-destructive">{erro}</p>
              ) : grupos === null ? (
                <p className="flex items-center justify-center gap-2 px-6 py-8 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Carregando grupos do BR NET
                </p>
              ) : encontrados.length === 0 ? (
                <p className="px-6 py-8 text-center text-sm text-muted-foreground">Nenhum grupo encontrado.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {encontrados.slice(0, MAX_LISTADOS).map((grupo) => (
                    <li key={grupo.id}>
                      <button
                        type="button"
                        onClick={() => escolher(grupo)}
                        className="flex w-full items-center gap-3 px-6 py-3 text-left transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
                      >
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">{grupo.name}</span>
                        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">BR NET {grupo.id}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {encontrados.length > MAX_LISTADOS ? (
                <p className="px-6 py-3 text-center text-xs text-muted-foreground">
                  Mostrando {MAX_LISTADOS} de {encontrados.length}. Refine a busca.
                </p>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
