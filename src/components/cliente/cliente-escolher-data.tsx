"use client";

import { useEffect, useState } from "react";

import { CalendarClock, Check, Loader2, X } from "lucide-react";

import { Button } from "@/src/components/ui/button";
import { cn } from "@/src/lib/utils";
import type { ClienteUnidade } from "@/src/types/cliente";

const FUSO = "America/Sao_Paulo";
const diaSemana = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "2-digit", month: "long", timeZone: FUSO });
const hora = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: FUSO });

function novaChave() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

// Escolha de data (visita ou apresentação) entre as opções que a BR MED sugeriu. Sem opções
// abertas, o modal diz que as datas ainda vão chegar.
export function ClienteEscolherData({
  unidade,
  tipo,
  onClose,
  onEscolhida,
}: {
  unidade: ClienteUnidade | null;
  tipo: "visita" | "apresentacao";
  onClose: () => void;
  onEscolhida?: () => void;
}) {
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [confirmada, setConfirmada] = useState<string | null>(null);
  const [chave, setChave] = useState("");

  // Cada abertura começa limpa e com uma chave nova (a mesma vale para os reenvios dela).
  useEffect(() => {
    if (!unidade) return;
    setEscolhida(null);
    setErro(null);
    setConfirmada(null);
    setChave(novaChave());
  }, [unidade, tipo]);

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
  const escolha = unidade.jornada.escolha?.[tipo] ?? null;
  const opcao = escolha?.opcoes.find((item) => item.id === escolhida) ?? null;

  const confirmar = async () => {
    if (!escolha || !opcao) return;
    setEnviando(true);
    setErro(null);
    try {
      const response = await fetch("/api/agendamentos/escolha", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ demandaId: unidade.id, tipo, opcaoId: opcao.id, versao: escolha.versao, chave }),
      });
      if (response.ok) {
        setConfirmada(opcao.inicio);
        onEscolhida?.();
      } else if (response.status === 409) {
        setErro("As datas mudaram ou esta já não está disponível. Atualize a página para ver as opções atuais.");
      } else {
        const dados = await response.json().catch(() => ({}));
        setErro(dados?.error ?? dados?.detail ?? "Não foi possível confirmar a data. Tente de novo.");
      }
    } catch {
      setErro("Não foi possível confirmar a data. Tente de novo.");
    } finally {
      setEnviando(false);
    }
  };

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

        {confirmada ? (
          <div className="flex gap-4 px-6 py-6">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#007891] text-white">
              <Check className="h-5 w-5" />
            </span>
            <p className="text-[0.9375rem] leading-relaxed">
              {visita ? "Visita técnica marcada" : "Apresentação marcada"} para{" "}
              <strong>
                {diaSemana.format(new Date(confirmada))}, às {hora.format(new Date(confirmada))}
              </strong>
              .
            </p>
          </div>
        ) : escolha ? (
          <div className="space-y-3 px-6 py-5">
            <p className="text-[0.9375rem]">Escolha a data que fica melhor para você (horário de Brasília):</p>
            <ul className="space-y-2" role="radiogroup" aria-label="Datas sugeridas">
              {escolha.opcoes.map((item) => {
                const ativa = item.id === escolhida;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={ativa}
                      onClick={() => setEscolhida(item.id)}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-lg border px-4 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        ativa ? "border-primary bg-primary/5" : "border-border hover:bg-muted/50",
                      )}
                    >
                      <span
                        className={cn(
                          "flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2",
                          ativa ? "border-primary" : "border-muted-foreground/40",
                        )}
                      >
                        {ativa ? <span className="h-2 w-2 rounded-full bg-primary" /> : null}
                      </span>
                      <span className="flex-1 font-medium first-letter:uppercase">{diaSemana.format(new Date(item.inicio))}</span>
                      <span className="text-sm text-muted-foreground">
                        {hora.format(new Date(item.inicio))}
                        {item.fim ? ` – ${hora.format(new Date(item.fim))}` : ""}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {visita ? <p className="text-sm text-muted-foreground">Nenhuma serve? Fale com a BR MED que sugerimos outras datas.</p> : null}
            {erro ? <p className="text-sm text-destructive">{erro}</p> : null}
          </div>
        ) : (
          <div className="flex gap-4 px-6 py-6">
            <span className="flex h-11 w-11 shrink-0 animate-estouro items-center justify-center rounded-xl bg-primary/10 text-primary [animation-delay:250ms] motion-reduce:animate-none">
              <CalendarClock className="h-5 w-5" />
            </span>
            <p className="text-[0.9375rem] leading-relaxed">
              A BR MED vai sugerir as datas {visita ? "da visita técnica" : "da apresentação"} em breve. Assim que estiverem aqui, é só
              escolher a que fica melhor para você.
            </p>
          </div>
        )}

        <footer className="flex justify-end gap-2 border-t border-border bg-muted/40 px-6 py-4">
          {escolha && !confirmada ? (
            <>
              <Button variant="ghost" onClick={onClose}>
                Cancelar
              </Button>
              <Button onClick={confirmar} disabled={!opcao || enviando}>
                {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Confirmar data
              </Button>
            </>
          ) : (
            <Button onClick={onClose}>{confirmada ? "Fechar" : "Entendi"}</Button>
          )}
        </footer>
      </div>
    </div>
  );
}
