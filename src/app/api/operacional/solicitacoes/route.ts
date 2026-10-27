import { NextResponse } from "next/server";

import { withOperatorRoute } from "@/src/lib/api-route";
import { jornadaForward } from "@/src/lib/jornada-api";

const STATUS = new Set(["sent", "accepted", "rejected"]);

// Fila do suporte: `sent` aguarda decisão; `accepted` e `rejected` são o histórico.
export const GET = withOperatorRoute(async (req, { email }) => {
  const status = new URL(req.url).searchParams.get("status") ?? "sent";
  if (!STATUS.has(status)) return NextResponse.json({ error: "Status inválido." }, { status: 400 });
  return jornadaForward(`/staff/requests?status=${status}`, { email });
});
