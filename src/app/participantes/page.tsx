import type { Metadata } from "next";

import { redirect } from "next/navigation";

import { auth } from "@/auth";
import ParticipantesPageClient from "@/src/app/participantes-page-client";

export const metadata: Metadata = {
  title: "Participantes da pesquisa | Painel NR-01",
};

type PageProps = {
  searchParams: Promise<{ cardId?: string | string[] }>;
};

export default async function ParticipantesPage({ searchParams }: PageProps) {
  // Só exige sessão: a listagem vem mascarada e é liberada para qualquer conta
  // do painel — quem pode criar/editar é decidido pela allowlist na API
  // (`podeGerenciar`), que é a barreira real.
  const session = await auth();
  if (!session) redirect("/login");

  const params = await searchParams;
  const cardIdParam = Array.isArray(params.cardId) ? params.cardId[0] : params.cardId;
  const cardId = /^\d+$/.test(String(cardIdParam ?? "").trim()) ? String(cardIdParam).trim() : undefined;
  return <ParticipantesPageClient initialCardId={cardId} />;
}
