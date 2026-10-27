"use client";

import { useEffect } from "react";

import { CalendarClock, X } from "lucide-react";

import { Button } from "@/src/components/ui/button";
import type { ClienteUnidade } from "@/src/types/cliente";

// Escolha de data (visita ou apresentação). As datas sugeridas pela BR MED ainda não
// são gravadas pelo painel: até lá, o modal diz o que acontece e quem entra em contato.
export function ClienteEscolherData({
  unidade,
  tipo,
  onClose,
}: {
  unidade: ClienteUnidade | null;
  tipo: "visita" | "apresentacao";
  onClose: () => void;
}) {
  useEffect(() => {
    if (!unidade) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [unidade, onClose]);

  if (!unidade) return null;
  const visita = tipo === "visita";

  return (
    <div className="fixed inset-0 z-50 flex animate-fade-in items-center justify-center bg-foreground/40 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="escolher-data-titulo"
        className="w-full max-w-lg animate-modal-pop overflow-hidden rounded-2xl bg-card shadow-xl motion-reduce:animate-none"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex items-start gap-3 border-b border-border px-6 pb-4 pt-5">
          <div className="flex-1">
            <p className="text-sm text-muted-foreground">{unidade.nome}</p>
            <h2 id="escolher-data-titulo" className="font-display text-xl font-semibold">
              {visita ? "Agendar visita técnica" : "Agendar apresentação"}
            </h2>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Fechar">
            <X className="h-4 w-4" />
          </Button>
        </header>
        <div className="flex gap-4 px-6 py-6">
          <span className="flex h-11 w-11 shrink-0 animate-estouro items-center justify-center rounded-xl bg-primary/10 text-primary [animation-delay:250ms] motion-reduce:animate-none">
            <CalendarClock className="h-5 w-5" />
          </span>
          <div className="space-y-2 text-[0.9375rem] leading-relaxed">
            <p>
              Em breve você vai escolher a data por aqui, entre as opções que nossa equipe sugerir. Por enquanto, a BR MED
              entra em contato com você para combinar {visita ? "a visita técnica" : "a apresentação"}.
            </p>
            {visita ? (
              <p className="text-sm text-muted-foreground">O questionário é enviado à sua equipe um dia antes da visita.</p>
            ) : (
              <p className="text-sm text-muted-foreground">A AEP é entregue na apresentação. Se precisar, dá para remarcar depois.</p>
            )}
          </div>
        </div>
        <footer className="flex justify-end border-t border-border bg-muted/40 px-6 py-4">
          <Button onClick={onClose}>Entendi</Button>
        </footer>
      </div>
    </div>
  );
}
