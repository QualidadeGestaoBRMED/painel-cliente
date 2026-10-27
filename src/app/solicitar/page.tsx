import type { Metadata } from "next";

import { redirect } from "next/navigation";

import { auth } from "@/auth";
import SolicitarPageClient from "@/src/app/solicitar/solicitar-page-client";

export const metadata: Metadata = {
  title: "Solicitar avaliação | BR MED",
};

type PageProps = {
  searchParams: Promise<{ grupo?: string | string[] }>;
};

export default async function SolicitarPage({ searchParams }: PageProps) {
  const session = await auth();
  if (!session) redirect("/login");

  const params = await searchParams;
  const grupo = Array.isArray(params.grupo) ? params.grupo[0] : params.grupo;
  const usuario = session.user?.email?.split("@")[0];
  return <SolicitarPageClient grupo={grupo?.trim() || null} usuario={usuario} />;
}
