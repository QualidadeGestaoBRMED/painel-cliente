import { withSuperadminRoute } from "@/src/lib/api-route";
import { jornadaForward } from "@/src/lib/jornada-api";

// Pessoas com o perfil operacional e o que cada uma pode fazer.
export const GET = withSuperadminRoute(async (_req, { email }) => jornadaForward("/admin/staff", { email }));
