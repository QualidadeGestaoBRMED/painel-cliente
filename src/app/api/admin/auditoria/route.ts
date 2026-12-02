import { NextResponse } from "next/server";

import { comPermissao } from "@/src/modulos/acesso/rotas";
import { auditoria } from "@/src/modulos/auditoria/servidor";

// Auditoria dos dados dos grupos cadastrados (super admin e customer).
export const GET = comPermissao("ver_auditoria", async () => NextResponse.json(await auditoria()));
