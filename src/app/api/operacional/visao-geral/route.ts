import { withOperatorRoute } from "@/src/lib/api-route";
import { jornadaForward } from "@/src/lib/jornada-api";

// Todos os grupos na jornada, resumidos pela Jornada a partir da home de cada cliente.
export const GET = withOperatorRoute(async (_req, { email }) => jornadaForward("/staff/overview", { email }));
