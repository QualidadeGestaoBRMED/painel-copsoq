import type { Metadata } from "next";

import { redirect } from "next/navigation";

import { auth } from "@/auth";
import ClientePageClient from "@/src/app/cliente-page-client";

export const metadata: Metadata = {
  title: "Acompanhamento NR-01 | BR MED",
};

type PageProps = {
  searchParams: Promise<{ grupo?: string | string[] }>;
};

// MVP do painel do cliente. Por enquanto exige a sessão interna e o grupo vem da
// URL (pré-visualização); com o login do cliente, o grupo sai da sessão.
export default async function ClientePage({ searchParams }: PageProps) {
  const session = await auth();
  if (!session) redirect("/login");

  const params = await searchParams;
  const grupo = Array.isArray(params.grupo) ? params.grupo[0] : params.grupo;
  // Login mostrado no topo: a parte do e-mail antes do @.
  const usuario = session.user?.email?.split("@")[0];
  return <ClientePageClient initialGrupo={grupo?.trim() || undefined} usuario={usuario} />;
}
