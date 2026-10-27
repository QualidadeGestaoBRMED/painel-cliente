"use client";

import { Search, X } from "lucide-react";

import { cn } from "@/src/lib/utils";

// Campo de busca das telas de avaliações (cliente e operacional), com o botão de limpar.
export function CampoBusca({
  valor,
  onChange,
  placeholder,
  className,
}: {
  valor: string;
  onChange: (valor: string) => void;
  placeholder: string;
  className?: string;
}) {
  return (
    <label className={cn("relative block w-full max-w-[26rem]", className)}>
      <span className="sr-only">{placeholder}</span>
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-[1.125rem] w-[1.125rem] -translate-y-1/2 text-muted-foreground" />
      <input
        value={valor}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="h-10 w-full rounded-md border border-input bg-card pl-10 pr-10 text-[0.9375rem] placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      {valor ? (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Limpar busca"
          className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted"
        >
          <X className="h-4 w-4" />
        </button>
      ) : null}
    </label>
  );
}
