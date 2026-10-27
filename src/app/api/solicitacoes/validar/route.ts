import { NextResponse } from "next/server";

import { withAuthenticatedRoute } from "@/src/lib/api-route";
import { jornadaForward } from "@/src/lib/jornada-api";
import { rateLimited } from "@/src/lib/participantes-route";

// Confere a planilha antes do envio (Jornada → COPSOQ `validar-planilha`). Nada é gravado.
export const POST = withAuthenticatedRoute(async (req, { email }) => {
  const limited = rateLimited("validar-planilha", email, 10);
  if (limited) return limited;
  const form = await req.formData().catch(() => null);
  const planilha = form?.get("planilha");
  if (!(planilha instanceof File)) return NextResponse.json({ error: "Anexe a planilha." }, { status: 400 });

  const body = new FormData();
  body.set("planilha", planilha, planilha.name);
  return jornadaForward("/requests/validate-roster", { method: "POST", body });
});
