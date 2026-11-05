"use client";

import { useState } from "react";

import { Check, Link2 } from "lucide-react";

import { cn } from "@/src/lib/utils";

// Copia o endereço completo (com o domínio) de um card ou de uma solicitação.
export function CopiarLink({
  caminho,
  rotulo = "Copiar link",
  compacto = false,
  className,
}: {
  caminho: string;
  rotulo?: string;
  compacto?: boolean;
  className?: string;
}) {
  const [copiado, setCopiado] = useState(false);
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(new URL(caminho, window.location.origin).toString());
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 1800);
    } catch {
      // Sem permissão de área de transferência: o endereço continua na barra do navegador.
    }
  };
  const Icone = copiado ? Check : Link2;
  return (
    <button
      type="button"
      onClick={copiar}
      title={copiado ? "Link copiado" : rotulo}
      aria-label={rotulo}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-md text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        compacto ? "h-8 w-8 justify-center" : "h-9 px-3",
        copiado && "text-[#007891]",
        className,
      )}
    >
      <Icone className="h-4 w-4" />
      {compacto ? null : copiado ? "Copiado" : rotulo}
    </button>
  );
}
