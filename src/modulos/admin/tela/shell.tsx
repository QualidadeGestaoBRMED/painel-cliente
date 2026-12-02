"use client";

import { useEffect, useState, type ComponentType, type ReactNode } from "react";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { LogOut, PanelLeftClose, PanelLeftOpen } from "lucide-react";

import { signOutAction } from "@/src/app/auth-actions";
import { cn } from "@/src/compartilhado/utils";

type Icone = ComponentType<{ className?: string }>;

export type ItemMenu = {
  rotulo: string;
  icone: Icone;
  ativo?: boolean;
  contador?: number;
  // Item que abre algo na própria página (fila, gavetas) ou que leva a outra rota.
  onClick?: () => void;
  href?: string;
};

export type GrupoMenu = { titulo: string; itens: ItemMenu[] };

const RECOLHIDA = "admin:sidebar-recolhida";

function lerRecolhida() {
  try {
    return window.localStorage.getItem(RECOLHIDA) === "1";
  } catch {
    return false;
  }
}

function gravarRecolhida(valor: boolean) {
  try {
    window.localStorage.setItem(RECOLHIDA, valor ? "1" : "0");
  } catch {
    // Sem storage (aba anônima, bloqueio): só não lembra na próxima visita.
  }
}

function Item({ item, recolhida, onNavegar }: { item: ItemMenu; recolhida: boolean; onNavegar: () => void }) {
  const Icone = item.icone;
  const classe = cn(
    "group/item relative flex h-[36px] w-full items-center gap-3 overflow-hidden rounded-md px-2 text-left text-[14px] font-medium text-white/85 transition-colors",
    "hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60",
    item.ativo &&
      "bg-gradient-to-b from-[#007891] to-[#007891]/70 text-white shadow-[0_1px_2px_0_rgb(0_0_0/.05),inset_0_1px_0_0_rgb(255_255_255/.12)] hover:bg-transparent",
    recolhida && "justify-center px-0",
  );
  const conteudo = (
    <>
      <Icone className={cn("size-[20px] shrink-0", item.ativo ? "text-white" : "text-white/50 group-hover/item:text-white/80")} />
      {recolhida ? null : <span className="flex-1 truncate">{item.rotulo}</span>}
      {item.contador ? (
        recolhida ? (
          <span className="absolute right-1 top-1 size-2 rounded-full bg-[#00AFAA]" aria-hidden="true" />
        ) : (
          <span className="rounded-full bg-white/15 px-1.5 text-[12px] tabular-nums text-white">{item.contador}</span>
        )
      ) : null}
    </>
  );
  const rotulo = item.contador ? `${item.rotulo} (${item.contador})` : item.rotulo;

  if (item.href) {
    return (
      <Link href={item.href} className={classe} title={recolhida ? rotulo : undefined} aria-label={recolhida ? rotulo : undefined}>
        {conteudo}
      </Link>
    );
  }
  return (
    <button
      type="button"
      onClick={() => {
        item.onClick?.();
        onNavegar();
      }}
      aria-current={item.ativo ? "page" : undefined}
      className={classe}
      title={recolhida ? rotulo : undefined}
      aria-label={recolhida ? rotulo : undefined}
    >
      {conteudo}
    </button>
  );
}

function Sidebar({ grupos, usuario, recolhida, onNavegar }: { grupos: GrupoMenu[]; usuario?: string; recolhida: boolean; onNavegar: () => void }) {
  const [saindo, setSaindo] = useState(false);
  return (
    <div className="flex h-full w-full flex-col bg-[#193B4F] text-white">
      <div className={cn("flex h-[88px] shrink-0 items-center", recolhida ? "justify-center" : "px-7")}>
        {recolhida ? (
          <img src="/logo_metadado.png" alt="BR MED" width={28} height={28} className="size-7 rounded" />
        ) : (
          <img src="/marca-br-med-branco.png" alt="BR MED Saúde Corporativa" width={220} height={41} className="h-7 w-auto" />
        )}
      </div>

      <nav className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto [scrollbar-width:none]" aria-label="Menu">
        {grupos.map((grupo) => (
          <div key={grupo.titulo} className="flex flex-col p-2">
            <div
              className={cn(
                "flex h-8 items-center px-4 text-[12px] font-medium uppercase text-white/50 transition-opacity",
                recolhida && "pointer-events-none -mt-8 opacity-0",
              )}
            >
              {grupo.titulo}
            </div>
            <ul className={cn("flex flex-col gap-1", recolhida ? "px-0" : "px-2")}>
              {grupo.itens.map((item) => (
                <li key={item.rotulo}>
                  <Item item={item} recolhida={recolhida} onNavegar={onNavegar} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className={cn("flex flex-col gap-2 border-t border-white/10", recolhida ? "items-center p-2" : "p-4")}>
        {usuario && !recolhida ? (
          <p className="truncate px-1 text-[12px] text-white/60" title={usuario}>
            {usuario}
          </p>
        ) : null}
        <button
          type="button"
          disabled={saindo}
          onClick={() => {
            setSaindo(true);
            void signOutAction();
          }}
          title={recolhida ? "Sair" : undefined}
          aria-label="Sair"
          className={cn(
            "inline-flex h-8 items-center gap-2 rounded-md border border-white/20 text-[14px] font-medium text-white/90 transition-colors hover:bg-white/10 disabled:opacity-60",
            recolhida ? "w-8 justify-center" : "w-full px-3",
          )}
        >
          <LogOut className="size-4" />
          {recolhida ? null : "Sair"}
        </button>
      </div>
    </div>
  );
}

// Moldura da área administrativa, no visual do painel operacional: menu lateral escuro (recolhível no
// desktop, gaveta no celular), barra de título e a área de conteúdo cinza com o canto arredondado
// encostado no menu. O item ativo segue a rota.
export function AdminShell({
  grupos: gruposSemAtivo,
  usuario,
  perfil,
  children,
}: {
  grupos: GrupoMenu[];
  usuario?: string;
  perfil: string;
  children: ReactNode;
}) {
  const rota = usePathname();
  const grupos = gruposSemAtivo.map((grupo) => ({
    ...grupo,
    itens: grupo.itens.map((item) => ({ ...item, ativo: Boolean(item.href && item.href !== "/" && rota.startsWith(item.href)) })),
  }));
  const [recolhida, setRecolhida] = useState(false);
  const [gaveta, setGaveta] = useState(false);
  useEffect(() => setRecolhida(lerRecolhida()), []);

  const alternar = () => {
    if (window.matchMedia("(min-width: 768px)").matches) {
      setRecolhida((atual) => {
        gravarRecolhida(!atual);
        return !atual;
      });
    } else {
      setGaveta((atual) => !atual);
    }
  };

  const inicial = (usuario ?? "?").charAt(0).toUpperCase();

  return (
    <div className="flex h-svh w-full overflow-hidden bg-[#193B4F]">
      <aside className={cn("hidden shrink-0 transition-[width] duration-300 ease-in-out md:block", recolhida ? "w-[48px]" : "w-[256px]")}>
        <Sidebar grupos={grupos} usuario={usuario} recolhida={recolhida} onNavegar={() => undefined} />
      </aside>

      {/* Celular: o menu abre como gaveta por cima do conteúdo. */}
      {gaveta ? (
        <div className="fixed inset-0 z-50 md:hidden">
          <button type="button" aria-label="Fechar menu" className="absolute inset-0 bg-black/40" onClick={() => setGaveta(false)} />
          <aside className="absolute inset-y-0 left-0 w-[256px] shadow-xl">
            <Sidebar grupos={grupos} usuario={usuario} recolhida={false} onNavegar={() => setGaveta(false)} />
          </aside>
        </div>
      ) : null}

      <main className="relative flex min-w-0 flex-1 flex-col">
        <header className="relative flex h-16 shrink-0 items-center gap-2 px-4 text-white before:absolute before:inset-y-3 before:-left-px before:w-px before:bg-gradient-to-b before:from-white/5 before:via-white/15 before:to-white/5 md:px-6 lg:px-8">
          <button
            type="button"
            onClick={alternar}
            aria-label={recolhida ? "Abrir menu" : "Recolher menu"}
            className="-ms-2 inline-flex size-9 items-center justify-center rounded-md text-white transition-colors hover:bg-white/10 hover:text-white/70"
          >
            {recolhida ? <PanelLeftOpen className="size-5" /> : <PanelLeftClose className="size-5" />}
          </button>
          <div className="ml-auto flex items-center gap-3">
            <span className="hidden text-[13px] text-white/70 sm:inline">{perfil}</span>
            <span
              className="flex size-8 items-center justify-center rounded-full bg-[#E5E7EB] text-[14px] font-semibold text-[#193B4F]"
              title={usuario}
              aria-label={usuario ? `Conectado como ${usuario}` : undefined}
            >
              {inicial}
            </span>
          </div>
        </header>
        <div className="min-h-0 flex-1 overflow-auto bg-[#F3F3F3] md:rounded-s-3xl">{children}</div>
      </main>
    </div>
  );
}
