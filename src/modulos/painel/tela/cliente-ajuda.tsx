"use client";

import { useCallback, useEffect, useLayoutEffect, useState } from "react";

import { createPortal } from "react-dom";

import { ArrowLeft, ArrowRight, Check, CircleHelp, Lightbulb, X } from "lucide-react";

import { LEGENDA } from "@/src/modulos/painel/tela/cliente-matriz-trilhas";
import { cn } from "@/src/compartilhado/utils";

// Guia com foco: cada passo destaca um pedaço real da tela (`data-tour="…"`) e explica
// ao lado, num balão. O resto da página escurece enquanto o guia está aberto.
type Passo = { alvo: string; titulo: string; texto: React.ReactNode };

// Bolinhas de cor com o nome, para os passos que explicam uma legenda.
function Cores({ itens }: { itens: ReadonlyArray<readonly [string, string]> }) {
  return (
    <span className="mt-2 grid gap-y-1">
      {itens.map(([nome, cor]) => (
        <span key={nome} className="inline-flex items-center gap-2">
          <span className={cn("h-2.5 w-5 shrink-0 rounded-full", cor)} />
          {nome}
        </span>
      ))}
    </span>
  );
}

const PASSOS_PAGINA: Passo[] = [
  {
    alvo: "resumo",
    titulo: "Comece pelos números",
    texto:
      "O panorama do contrato: quantas AEPs já foram entregues, quantas pendências dependem de você (e há quanto tempo a mais antiga espera), quantas unidades já começaram e quantas estão em andamento. O \"?\" de cada card explica como o número é calculado.",
  },
  {
    alvo: "matriz",
    titulo: "Suas avaliações, etapa por etapa",
    texto:
      "Uma linha por unidade, da solicitação à entrega da AEP: início, visitas, questionário, elaboração e AEP entregue. Visita técnica e questionário acontecem ao mesmo tempo; a elaboração começa quando os dois terminam. Clique numa unidade para ver o detalhe.",
  },
  {
    alvo: "matriz-filtros",
    titulo: "Busque, filtre e leia as cores",
    texto: (
      <>
        Busque pelo nome da unidade ou filtre por quem está com a próxima ação. Cada cor diz a situação da etapa:
        <Cores itens={LEGENDA} />
      </>
    ),
  },
  {
    alvo: "pendencias",
    titulo: "O que a BR MED aguarda de você",
    texto:
      "As ações que só você pode fazer, como combinar a data da visita ou engajar a equipe no questionário, das mais antigas para as mais novas. Enquanto estiverem pendentes, a unidade não avança. O botão de cada uma leva direto ao que precisa ser feito.",
  },
  {
    alvo: "sino",
    titulo: "Notificações",
    texto: "O sino avisa quando uma pesquisa atinge o quórum. Clique no aviso para abrir a unidade.",
  },
];

// Com o detalhe da unidade aberto: o que cada bloco do modal diz. Passos cujo bloco não
// existe nesta unidade (ex.: sem pesquisa ainda) saem do guia.
const PASSOS_MODAL: Passo[] = [
  {
    alvo: "modal-rastreio",
    titulo: "Onde está sua AEP",
    texto:
      "O caminho da unidade até a entrega da AEP, com a etapa de agora destacada. Visita e questionário correm em paralelo. Em \"Ver detalhes\", você vê com quem esteve cada etapa e quanto tempo ela levou.",
  },
  {
    alvo: "modal-participacao",
    titulo: "Como está a participação",
    texto:
      "O anel mostra quanto do mínimo de respostas já foi alcançado. O quórum só fecha quando cada grupo (GHE) chega ao mínimo: respostas a mais em um não compensam a falta em outro. Clique num grupo para ver as respostas por setor.",
  },
  {
    alvo: "modal-atividades",
    titulo: "Suas atividades",
    texto:
      "O que a BR MED precisa de você nesta unidade: agendar a visita técnica e engajar os participantes no questionário. Em amarelo, o que está pendente agora; o que ainda não pode ser feito aparece mais claro.",
  },
  {
    alvo: "modal-abas",
    titulo: "Visão geral e Participantes",
    texto:
      "Em Participantes, a lista de convidados e quem já respondeu. Quando a unidade tem mais de uma pesquisa, o seletor ao lado alterna entre elas.",
  },
  {
    alvo: "modal-exportar",
    titulo: "Exportar informativo",
    texto: "Gera um informativo da pesquisa desta unidade, pronto para imprimir ou compartilhar.",
  },
];

const FOLGA = 8;
const LARGURA = 336;

// Onde começa a área visível de verdade: abaixo da barra do topo e, dentro do detalhe da
// unidade, abaixo do cabeçalho fixo dele (a menos que o alvo seja o próprio cabeçalho).
function topoLivre(alvo: Element | null) {
  const barra = document.querySelector("[data-topbar]")?.getBoundingClientRect().bottom ?? 0;
  const cabecalho = document.querySelector("[data-modal-unidade] header");
  if (!cabecalho || (alvo && cabecalho.contains(alvo))) return barra;
  return Math.max(barra, cabecalho.getBoundingClientRect().bottom);
}

type Caixa = { top: number; left: number; width: number; height: number };

function Guia({ passos: todos, onClose }: { passos: Passo[]; onClose: () => void }) {
  const [passos] = useState(() => {
    const presentes = todos.filter((item) => document.querySelector(`[data-tour="${item.alvo}"]`));
    return presentes.length > 0 ? presentes : todos;
  });
  const [passo, setPasso] = useState(0);
  const [caixa, setCaixa] = useState<Caixa | null>(null);
  const [altura, setAltura] = useState(0);
  const [topo, setTopo] = useState(FOLGA);
  const [viewport, setViewport] = useState({ w: 0, h: 0 });

  const fechar = onClose;

  const medir = useCallback(() => {
    const el = document.querySelector<HTMLElement>(`[data-tour="${passos[passo].alvo}"]`);
    setViewport({ w: window.innerWidth, h: window.innerHeight });
    if (!el) return setCaixa(null);
    const r = el.getBoundingClientRect();
    // Alvo mais alto que a tela: destaca só a parte visível.
    const topo = topoLivre(el) + FOLGA;
    const top = Math.max(r.top, topo);
    const bottom = Math.min(r.bottom, window.innerHeight - FOLGA);
    setCaixa({ top: top - FOLGA, left: r.left - FOLGA, width: r.width + FOLGA * 2, height: Math.max(bottom - top, 24) + FOLGA * 2 });
    setTopo(topo);
  }, [passo, passos]);

  // Leva o alvo para a tela e mede de novo quando a rolagem termina.
  useLayoutEffect(() => {
    const el = document.querySelector<HTMLElement>(`[data-tour="${passos[passo].alvo}"]`);
    if (el) {
      // Alinha o alvo logo abaixo da barra e do cabeçalho fixos, e não escondido atrás deles.
      el.style.scrollMarginTop = `${topoLivre(el) + FOLGA * 2}px`;
      el.scrollIntoView({ block: "start", behavior: "auto" });
    }
    medir();
  }, [passo, medir, passos]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // O Esc fecha só o guia, não o modal que está por baixo.
      if (event.key === "Escape") {
        event.stopPropagation();
        fechar();
      }
      if (event.key === "ArrowRight") setPasso((atual) => Math.min(passos.length - 1, atual + 1));
      if (event.key === "ArrowLeft") setPasso((atual) => Math.max(0, atual - 1));
    };
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("resize", medir);
    window.addEventListener("scroll", medir, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("resize", medir);
      window.removeEventListener("scroll", medir, true);
    };
  }, [fechar, medir, passos.length]);

  const atual = passos[passo];
  const ultimo = passo === passos.length - 1;

  // Balão: abaixo do alvo, ou acima se não couber; se nenhum couber (alvo alto), fixo no rodapé.
  const largura = Math.min(LARGURA, viewport.w - 24);
  let estilo: React.CSSProperties = { width: largura, left: Math.max(12, (viewport.w - largura) / 2), top: Math.max(12, (viewport.h - altura) / 2) };
  if (caixa) {
    const left = Math.min(Math.max(12, caixa.left), viewport.w - largura - 12);
    const abaixo = caixa.top + caixa.height + 12;
    const acima = caixa.top - altura - 12;
    if (abaixo + altura <= viewport.h - 12) estilo = { width: largura, left, top: abaixo };
    else if (acima >= topo) estilo = { width: largura, left, top: acima };
    else estilo = { width: largura, left, top: viewport.h - altura - 16 };
  }

  return createPortal(
        <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-labelledby="ajuda-titulo">
          {/* Bloqueia a página por baixo; o recorte claro vem do box-shadow do destaque. */}
          <div className="absolute inset-0" onClick={fechar} />
          {caixa ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute rounded-xl shadow-[0_0_0_9999px_rgba(25,59,79,0.55)] ring-2 ring-white transition-all duration-300 motion-reduce:transition-none"
              style={{ top: caixa.top, left: caixa.left, width: caixa.width, height: caixa.height }}
            />
          ) : (
            <div className="pointer-events-none absolute inset-0 bg-[rgba(25,59,79,0.55)]" />
          )}
          <div
            ref={(el) => {
              if (el && el.offsetHeight !== altura) setAltura(el.offsetHeight);
            }}
            className="absolute rounded-xl border border-border bg-card p-4 text-card-foreground shadow-[0_16px_40px_rgba(25,59,79,0.3)] transition-[top,left] duration-300 motion-reduce:transition-none"
            style={estilo}
          >
            <div className="flex items-start justify-between gap-3">
              <p className="text-[0.6875rem] font-semibold uppercase tracking-wide text-primary">
                Passo {passo + 1} de {passos.length}
              </p>
              <button
                type="button"
                onClick={fechar}
                aria-label="Fechar guia"
                className="-mr-1 -mt-1 inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <h3 id="ajuda-titulo" className="mt-1 font-display text-base font-semibold">
              {atual.titulo}
            </h3>
            <div className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{atual.texto}</div>
            <div className="mt-4 flex justify-center gap-1.5" aria-hidden="true">
              {passos.map((item, index) => (
                <span key={item.alvo} className={cn("h-1.5 rounded-full transition-all", index === passo ? "w-4 bg-primary" : "w-1.5 bg-border")} />
              ))}
            </div>
            <div className="mt-3 flex items-center justify-between gap-2">
              <div className="contents">
                {passo > 0 ? (
                  <button
                    type="button"
                    onClick={() => setPasso((valor) => valor - 1)}
                    className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1.5 text-sm font-medium hover:bg-muted"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Anterior
                  </button>
                ) : null}
                <button
                  type="button"
                  autoFocus
                  onClick={() => (ultimo ? fechar() : setPasso((valor) => valor + 1))}
                  className="ml-auto inline-flex items-center gap-1 rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:bg-primary/90"
                >
                  {ultimo ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Entendi
                    </>
                  ) : (
                    <>
                      Próximo
                      <ArrowRight className="h-3.5 w-3.5" />
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>,
    document.body,
  );
}

const CENTRAL_DE_AJUDA = "https://ajuda.grupobrmed.com.br/";

// Ajuda: leva à central de ajuda da BR MED, em outra aba.
export function AjudaLink() {
  return (
    <a
      href={CENTRAL_DE_AJUDA}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1.5 rounded-md bg-white px-2.5 py-1 text-[0.8125rem] font-bold text-[#273b4b] transition-colors hover:bg-white/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
    >
      <CircleHelp className="h-3.5 w-3.5" />
      Ajuda
    </a>
  );
}

// Lâmpada flutuante no canto inferior direito: abre o guia com foco. Com o detalhe de uma unidade aberto, o guia explica o
// modal; fora dele, explica a página.
export function GuiaBotao() {
  const [passos, setPassos] = useState<Passo[] | null>(null);
  const [montado, setMontado] = useState(false);
  const fechar = useCallback(() => setPassos(null), []);
  const [modalAberto, setModalAberto] = useState(false);
  useEffect(() => setMontado(true), []);
  // O modal da unidade escurece a página; a lâmpada ganha destaque enquanto ele está aberto.
  useEffect(() => {
    const atualizar = () => setModalAberto(Boolean(document.querySelector("[data-modal-unidade]")));
    atualizar();
    const observer = new MutationObserver(atualizar);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
  if (!montado) return null;
  // Portal no body: fora da barra do topo (que tem contexto de empilhamento próprio) e acima do
  // modal da unidade (z-40), para a lâmpada nunca parecer atrás dele. O guia aberto (z-60) cobre os dois.
  return createPortal(
    <>
      <button
        type="button"
        onClick={() => setPassos(document.querySelector("[data-modal-unidade]") ? PASSOS_MODAL : PASSOS_PAGINA)}
        aria-label="Abrir o guia do painel"
        className={cn(
          "group fixed bottom-4 right-4 z-[55] inline-flex h-11 items-center justify-center overflow-hidden rounded-full px-[0.8125rem] bg-primary text-primary-foreground shadow-lg transition-all hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
          modalAberto && "h-12 px-[0.9375rem] ring-4 ring-white shadow-[0_8px_24px_rgba(25,59,79,0.45)]",
        )}
      >
        {/* Ancorado à direita: ao revelar o texto o botão cresce para a esquerda e a lâmpada acompanha. */}
        <span className="max-w-0 overflow-hidden whitespace-nowrap pr-0 text-[0.8125rem] font-medium leading-none opacity-0 transition-[max-width,opacity,padding] duration-300 ease-out group-hover:max-w-[18rem] group-hover:pr-3 group-hover:opacity-100 group-focus-visible:max-w-[18rem] group-focus-visible:pr-3 group-focus-visible:opacity-100">
          Guia do painel: como ler esta tela
        </span>
        <Lightbulb className={cn("h-4 w-4 shrink-0", modalAberto && "h-5 w-5")} />
      </button>
      {passos ? <Guia passos={passos} onClose={fechar} /> : null}
    </>,
    document.body,
  );
}
