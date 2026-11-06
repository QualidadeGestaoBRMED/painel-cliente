import { withOperatorRoute } from "@/src/lib/api-route";
import { jornadaForward } from "@/src/lib/jornada-api";

// Grupos para o suporte abrir uma solicitação: os ativos no BR NET mais os que a Jornada já conhece.
export const GET = withOperatorRoute(async (_req, { email }) => jornadaForward("/staff/groups", { email }));
