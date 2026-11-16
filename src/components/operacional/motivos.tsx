"use client";

import { useEffect, useState } from "react";

import { Loader2 } from "lucide-react";

import { cn } from "@/src/lib/utils";

export type TipoMotivo = "visit_cancel" | "demand_archive" | "request_reject";

const OUTRO = "Outro";

// Motivos ativos de um formulário, das Configurações. Sem a Jornada, só "Outro" (texto livre).
function useMotivos(tipo: TipoMotivo): string[] | null {
  const [motivos, setMotivos] = useState<string[] | null>(null);
  useEffect(() => {
    let vivo = true;
    fetch(`/api/motivos?tipo=${tipo}`, { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : []))
      .then((itens: Array<{ label: string }>) => vivo && setMotivos(itens.map((item) => item.label)))
      .catch(() => vivo && setMotivos([]));
    return () => {
      vivo = false;
    };
  }, [tipo]);
  return motivos;
}

export type MotivoEscolhido = { texto: string; valido: boolean };

// Os marcados num texto só, como vai para a Jornada e para o histórico: "A; B; Outro: ...".
export function textoDoMotivo(marcados: string[], outro: string): string {
  return marcados.map((item) => (item === OUTRO ? `${OUTRO}: ${outro.trim()}` : item)).join("; ");
}

// Checkboxes com os motivos do formulário (mais de um pode ser marcado) e "Outro", que abre o
// texto livre e o torna obrigatório. `onChange` recebe o texto final e se ele pode ser enviado.
export function MotivosCheckbox({
  tipo,
  legenda,
  onChange,
}: {
  tipo: TipoMotivo;
  legenda: string;
  onChange: (motivo: MotivoEscolhido) => void;
}) {
  const opcoes = useMotivos(tipo);
  const [marcados, setMarcados] = useState<string[]>([]);
  const [outro, setOutro] = useState("");
  const comOutro = marcados.includes(OUTRO);

  useEffect(() => {
    onChange({
      texto: textoDoMotivo(marcados, outro),
      valido: marcados.length > 0 && (!comOutro || outro.trim().length >= 3),
    });
    // Só o que foi escolhido dispara: `onChange` muda a cada render de quem usa.
  }, [marcados, outro, comOutro]);

  const alternar = (item: string) =>
    setMarcados((atual) => (atual.includes(item) ? atual.filter((marcado) => marcado !== item) : [...atual, item]));

  return (
    <fieldset>
      <legend className="text-sm font-medium">{legenda}</legend>
      {opcoes === null ? (
        <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Carregando os motivos
        </p>
      ) : (
        <div className="mt-2 grid gap-1.5">
          {[...opcoes, OUTRO].map((item) => (
            <label key={item} className="flex cursor-pointer items-center gap-2.5 text-sm">
              <input type="checkbox" checked={marcados.includes(item)} onChange={() => alternar(item)} className="h-4 w-4 accent-[#007891]" />
              {item}
            </label>
          ))}
        </div>
      )}
      {comOutro ? (
        <textarea
          aria-label="Outro motivo"
          value={outro}
          onChange={(event) => setOutro(event.target.value)}
          maxLength={300}
          rows={2}
          autoFocus
          placeholder="Descreva o motivo"
          className={cn(
            "mt-2 w-full rounded-md border border-input bg-card px-3 py-2 text-sm",
            "focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30",
          )}
        />
      ) : null}
    </fieldset>
  );
}
