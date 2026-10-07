"use client";

import { memo, useEffect, useMemo, useState } from "react";

import { ChevronRight } from "lucide-react";

import { ParticipacaoCelula, PesquisaFaseMini } from "@/src/components/cliente/cliente-quorum-resumo";
import { pesquisasDaUnidade } from "@/src/components/cliente/cliente-status";
import { Button } from "@/src/components/ui/button";
import { Card } from "@/src/components/ui/card";
import { cn } from "@/src/lib/utils";
import type { ClienteUnidade } from "@/src/types/cliente";

const numero = new Intl.NumberFormat("pt-BR");
const PAGE_SIZE = 20;
// Colunas compartilhadas entre o cabeçalho e as linhas (md+). No celular a linha empilha.
const GRID = "md:grid md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1.4fr)_88px_20px] md:items-center md:gap-6";

function UnidadeRow({ unidade, onOpen }: { unidade: ClienteUnidade; onOpen: (unidade: ClienteUnidade) => void }) {
  const principal = pesquisasDaUnidade(unidade)[0] ?? null;
  const pesquisa = principal?.pesquisa ?? null;

  return (
    <button
      type="button"
      onClick={() => onOpen(unidade)}
      className={cn(
        "group relative w-full space-y-3 px-4 py-4 pr-10 text-left transition-colors hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none md:space-y-0 md:px-5 md:pr-5",
        GRID,
      )}
    >
      <div className="min-w-0">
        <p className="truncate font-semibold" title={unidade.nome}>
          {unidade.nome}
        </p>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">
          {principal ? `Pesquisa ${principal.servico.sigla}` : unidade.servicoContratado}
          {/* No celular a etapa vira texto nesta linha: a coluna de pontos não cabe. */}
          {pesquisa ? <span className="md:hidden"> · {pesquisa.faseLabel}</span> : null}
        </p>
      </div>

      {pesquisa ? (
        <>
          <div className="hidden min-w-0 md:block">
            <PesquisaFaseMini pesquisa={pesquisa} />
          </div>
          <ParticipacaoCelula pesquisa={pesquisa} />
          <p className="hidden text-sm tabular-nums md:block md:text-right">
            {pesquisa.quorum ? (
              <>
                <span className="font-semibold">{numero.format(pesquisa.quorum.totalRespostas)}</span>
                <span className="text-muted-foreground"> / {numero.format(pesquisa.quorum.totalColaboradores)}</span>
              </>
            ) : (
              <span className="text-muted-foreground">-</span>
            )}
          </p>
        </>
      ) : (
        <p className="text-sm text-muted-foreground md:col-span-3">
          A pesquisa com os colaboradores ainda não foi aberta.
        </p>
      )}

      <ChevronRight className="absolute right-3 top-5 h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary md:static md:block" />
    </button>
  );
}

function ClienteUnidadesTableComponent({
  unidades,
  onOpen,
}: {
  unidades: ClienteUnidade[];
  onOpen: (unidade: ClienteUnidade) => void;
}) {
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [unidades]);

  const totalPages = Math.max(1, Math.ceil(unidades.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * PAGE_SIZE;
  const pageRows = useMemo(() => unidades.slice(start, start + PAGE_SIZE), [unidades, start]);

  return (
    <Card className="overflow-hidden">
      <div
        className={cn(
          "hidden border-b border-border bg-muted/50 px-5 py-3 text-xs uppercase tracking-wide text-muted-foreground md:grid",
          GRID,
        )}
      >
        <span>Unidade</span>
        <span>Etapa da pesquisa</span>
        <span>Quórum de participação</span>
        <span className="text-right">Respostas</span>
        <span />
      </div>

      {pageRows.length === 0 ? (
        <p className="px-5 py-12 text-center text-sm text-muted-foreground">Nenhuma unidade encontrada.</p>
      ) : (
        <div className="divide-y divide-border/70">
          {pageRows.map((unidade) => (
            <UnidadeRow key={unidade.id} unidade={unidade} onOpen={onOpen} />
          ))}
        </div>
      )}

      {unidades.length > PAGE_SIZE ? (
        <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-3 text-sm text-muted-foreground">
          <span>
            {start + 1}-{start + pageRows.length} de {unidades.length}
          </span>
          <div className="flex items-center gap-1">
            <Button variant="outline" size="sm" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
              Anterior
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Próxima
            </Button>
          </div>
        </div>
      ) : null}
    </Card>
  );
}

export const ClienteUnidadesTable = memo(ClienteUnidadesTableComponent);
