"use client";

import { useEffect, useState } from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { ArrowLeft, Search, Users } from "lucide-react";

import { ParticipantesPanel } from "@/src/components/dashboard/participantes-panel";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";
import { hasDashboardReturnState } from "@/src/lib/dashboard-return-state";

// Rota dedicada do cadastro de participantes, no mesmo formato do reenvio: o
// modal do dashboard só linka para cá com `?cardId=`. A tela em si é o painel
// que já existia — aqui só entra a moldura (cabeçalho, escopo, busca de card
// para quem chega sem id).
export default function ParticipantesPageClient({ initialCardId }: { initialCardId?: string }) {
  const router = useRouter();
  const [cardId, setCardId] = useState(initialCardId ?? "");
  const [busca, setBusca] = useState(initialCardId ?? "");
  // Quem chegou pelo modal deixou um snapshot do painel para trás: aí o voltar é
  // history.back(), que devolve a tela como estava. Chegou por URL direta/
  // favorito, não há o que restaurar e o voltar é um link normal (back levaria
  // para fora do painel). Só depois de montar, para não divergir do SSR.
  const [podeVoltarNoHistorico, setPodeVoltarNoHistorico] = useState(false);

  useEffect(() => {
    setPodeVoltarNoHistorico(hasDashboardReturnState());
  }, []);

  return (
    <main className="min-h-screen bg-background">
      <div className="container py-6 sm:py-8">
        {/* Mesma largura da página do dashboard: esta rota é a continuação daquela
            tela, e uma moldura mais estreita fazia a nav e a lista pularem de
            largura na ida e na volta. Largura também é o que a linha do
            participante pede — nome, tags, contato, lotação e ação, com o zoom de
            125% do painel comendo parte do útil; em 6xl o contato saía com "…". */}
        <div className="mx-auto flex w-full max-w-[1800px] flex-col gap-4">
          {/* Mesmas medidas do DashboardHeader — padding, distância marca/título,
              altura da marca e corpo do título. Só o lado direito é diferente (um
              botão contra três controles), então a linha não precisa quebrar em
              lg. width/height explícitos no img: sem eles o w-auto vale 0 até a
              imagem carregar e o título salta ~176px para a direita (CLS). */}
          <header className="rounded-lg border border-border bg-card p-4 shadow-sm sm:p-6">
            <div className="flex items-center justify-between gap-4">
              <div className="flex min-w-0 items-center gap-8 sm:gap-10">
                <img
                  src="/marca-principal-cor-small.png"
                  alt="BR MED Saúde Corporativa"
                  width={220}
                  height={50}
                  className="h-10 w-auto sm:h-11"
                />
                <p className="min-w-0 truncate text-lg font-semibold text-foreground sm:pl-2 sm:text-xl">
                  Participantes da pesquisa
                </p>
              </div>
              {podeVoltarNoHistorico ? (
                <Button variant="ghost" size="sm" className="shrink-0" onClick={() => router.back()}>
                  <ArrowLeft className="h-4 w-4" />
                  Voltar
                </Button>
              ) : (
                <Button variant="ghost" size="sm" asChild className="shrink-0">
                  <Link href="/dashboard">
                    <ArrowLeft className="h-4 w-4" />
                    Voltar
                  </Link>
                </Button>
              )}
            </div>
          </header>

          {cardId ? (
            <ParticipantesPanel key={cardId} cardId={cardId} alwaysOpen />
          ) : (
            <div className="rounded-lg border border-border bg-card p-6 shadow-sm sm:p-8">
              <div className="mx-auto flex w-full max-w-md flex-col items-center gap-5 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Users className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-base font-semibold">De qual pesquisa você quer ver os participantes?</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Informe o card id da pesquisa COPSOQ no Pipefy. Cadastrar aqui não dispara convite.
                  </p>
                </div>
                <form
                  className="w-full space-y-3 text-left"
                  onSubmit={(event) => {
                    event.preventDefault();
                    setCardId(busca.trim());
                  }}
                >
                  <div className="space-y-2">
                    <Label htmlFor="card-id">ID do card da pesquisa</Label>
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="card-id"
                        className="pl-9"
                        inputMode="numeric"
                        autoComplete="off"
                        placeholder="Ex.: 1352972226"
                        value={busca}
                        onChange={(event) => setBusca(event.target.value.replace(/\D/g, ""))}
                      />
                    </div>
                  </div>
                  <Button type="submit" className="w-full" disabled={busca.trim().length === 0}>
                    Ver participantes
                  </Button>
                </form>
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
