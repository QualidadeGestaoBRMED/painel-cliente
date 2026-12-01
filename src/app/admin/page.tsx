import type { Metadata } from "next";

import { redirect } from "next/navigation";

import { auth } from "@/auth";
import AdminClient from "@/src/app/admin/admin-client";
import { ehAdmin } from "@/src/lib/acesso";

export const metadata: Metadata = {
  title: "Admin | Acompanhamento NR-01 | BR MED",
};

// Aba Admin: grupos (grupo_id do BR NET ligado ao grupo do snapshot) e quem vê o quê.
export default async function AdminPage() {
  const session = await auth();
  if (!session?.user?.email) redirect("/login");
  if (!ehAdmin(session.user.email)) redirect("/");
  return <AdminClient />;
}
