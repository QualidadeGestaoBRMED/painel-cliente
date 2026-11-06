import { withOperatorRoute } from "@/src/lib/api-route";
import { jornadaForward } from "@/src/lib/jornada-api";

// Demandas arquivadas, mais recentes primeiro.
export const GET = withOperatorRoute(async (_req, { email }) => jornadaForward("/staff/demands/archived", { email }));
