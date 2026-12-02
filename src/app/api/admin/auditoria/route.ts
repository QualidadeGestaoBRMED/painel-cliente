import { NextResponse } from "next/server";

import { comPermissao } from "@/src/modulos/acesso/rotas";
import { auditoria } from "@/src/modulos/auditoria/servidor";

// Auditoria dos dados dos grupos cadastrados (escopo view_audit).
export const GET = comPermissao("view_audit", async () => NextResponse.json(await auditoria()));
