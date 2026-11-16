import { withSuperadminRoute } from "@/src/lib/api-route";
import { jornadaForward } from "@/src/lib/jornada-api";

// Parâmetros com o valor em vigor, o padrão, os limites e quem mudou por último.
export const GET = withSuperadminRoute(async (_req, { email }) => jornadaForward("/admin/parameters", { email }));
