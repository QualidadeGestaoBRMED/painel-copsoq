import type { Metadata } from "next";

import Link from "next/link";

import { ShieldAlert } from "lucide-react";

import { auth } from "@/auth";
import ReenvioPageClient from "@/src/app/reenvio-page-client";
import { Button } from "@/src/components/ui/button";
import { canAccessReenvio } from "@/src/lib/reenvio-access";

export const metadata: Metadata = {
  title: "Reenvio de pesquisa | Painel NR-01",
};

type PageProps = {
  searchParams: Promise<{ cardId?: string | string[] }>;
};

export default async function ReenvioPage({ searchParams }: PageProps) {
  // O proxy já exige sessão; aqui aplicamos o segundo nível (allowlist).
  // A API revalida de novo — este gate é UX, não a única barreira.
  const session = await auth();
  if (!canAccessReenvio(session?.user?.email)) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="flex w-full max-w-md flex-col items-center gap-4 rounded-lg border border-border bg-card p-8 text-center shadow-sm">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div>
            <p className="text-base font-semibold">Acesso restrito</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Sua conta não tem permissão para o reenvio de pesquisas. Solicite o acesso ao administrador do painel.
            </p>
          </div>
          <Button variant="outline" asChild>
            <Link href="/dashboard">Voltar ao painel</Link>
          </Button>
        </div>
      </main>
    );
  }

  const params = await searchParams;
  const cardIdParam = Array.isArray(params.cardId) ? params.cardId[0] : params.cardId;
  return <ReenvioPageClient initialCardId={cardIdParam} />;
}
