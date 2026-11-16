import "server-only";

import { cache } from "react";

import { actorHeader, jornadaConfig } from "@/src/lib/jornada-api";
import type { Acesso, Permissao } from "@/src/types/acesso";

export type { Acesso, Permissao } from "@/src/types/acesso";

const TODAS: Permissao[] = [
  "view",
  "requests",
  "schedules",
  "visit_report",
  "questionnaire_report",
  "aep",
  "questionnaire",
  "participants",
  "reminders",
  "demands",
  "attachments",
];

export const SEM_ACESSO: Acesso = { papel: "nenhum", permissoes: [] };

// O que a pessoa pode fazer na BR MED, segundo a Jornada (a única que sabe): superadmin é quem está
// em `ALLOWED_EMAILS_NR_01` do back; operacional, quem foi cadastrado nas Configurações. Com a
// Jornada fora do ar ninguém opera (fail closed): sem ela o operacional não tem dados de qualquer jeito.
export const acessoDe = cache(async (email: string | null | undefined): Promise<Acesso> => {
  if (!email) return SEM_ACESSO;
  try {
    const { baseUrl, apiKey } = jornadaConfig();
    const response = await fetch(`${baseUrl}/v1/staff/me`, {
      headers: { "X-Api-Key": apiKey, ...actorHeader(email) },
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) return SEM_ACESSO;
    const corpo = (await response.json()) as { role?: string; permissions?: string[] };
    if (corpo.role === "superadmin") return { papel: "superadmin", permissoes: TODAS };
    if (corpo.role !== "operational") return SEM_ACESSO;
    const permissoes = (corpo.permissions ?? []).filter((item): item is Permissao => TODAS.includes(item as Permissao));
    return { papel: "operacional", permissoes };
  } catch {
    return SEM_ACESSO;
  }
});

export function pode(acesso: Acesso, permissao: Permissao): boolean {
  return acesso.papel === "superadmin" || acesso.permissoes.includes(permissao);
}
