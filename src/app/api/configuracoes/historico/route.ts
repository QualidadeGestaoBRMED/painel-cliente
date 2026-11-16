import { withSuperadminRoute } from "@/src/lib/api-route";
import { jornadaForward } from "@/src/lib/jornada-api";

// As últimas alterações das Configurações, mais novas primeiro.
export const GET = withSuperadminRoute(async (_req, { email }) => jornadaForward("/admin/audit?limit=200", { email }));
