"use client";

import { memo, useMemo } from "react";

import { ChevronRight } from "lucide-react";

import {
  ParticipacaoCelula,
  PesquisaFaseMini,
} from "@/src/components/cliente/cliente-quorum-resumo";
import {
  pesquisasDaUnidade,
  situacaoDaPesquisa,
  type PesquisaSituacao,
} from "@/src/components/cliente/cliente-status";
import { cn } from "@/src/lib/utils";
import type { ClienteUnidade } from "@/src/types/cliente";

const numero = new Intl.NumberFormat("pt-BR");

// Mesmas etapas das abas e do gráfico de situação, na ordem da jornada.
const COLUNAS: Array<{
  id: string;
  label: string;
  situacoes: PesquisaSituacao[];
  cor: string;
}> = [
  {
    id: "em_coleta",
    label: "Em coleta",
    situacoes: ["precisa_respostas", "minimo_atingido"],
    cor: "#7DB9C7",
  },
  {
    id: "em_analise",
    label: "Em análise",
    situacoes: ["em_analise"],
    cor: "#3E98AD",
  },
  {
    id: "concluida",
    label: "Concluídas",
    situacoes: ["concluida"],
    cor: "#00667C",
  },
  {
    id: "nao_iniciada",
    label: "Não iniciadas",
    situacoes: ["nao_iniciada"],
    cor: "hsl(var(--border))",
  },
];

function UnidadeCard({
  unidade,
  onOpen,
}: {
  unidade: ClienteUnidade;
  onOpen: (unidade: ClienteUnidade) => void;
}) {
  const principal = pesquisasDaUnidade(unidade)[0] ?? null;
  const pesquisa = principal?.pesquisa ?? null;

  return (
    <button
      type="button"
      onClick={() => onOpen(unidade)}
      className="group w-full rounded-lg border border-border bg-card p-3 text-left shadow-sm transition-colors hover:border-primary/40 hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold" title={unidade.nome}>
            {unidade.nome}
          </p>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {principal
              ? `Pesquisa ${principal.servico.sigla}`
              : unidade.servicoContratado}
          </p>
        </div>
        <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
      </div>

      {pesquisa ? (
        <div className="mt-3 space-y-3">
          <ParticipacaoCelula pesquisa={pesquisa} />
          {pesquisa.quorum ? (
            <p className="text-xs tabular-nums text-muted-foreground">
              <span className="font-semibold text-foreground">
                {numero.format(pesquisa.quorum.totalRespostas)}
              </span>{" "}
              / {numero.format(pesquisa.quorum.totalColaboradores)} respostas
            </p>
          ) : null}
        </div>
      ) : (
        <p className="mt-3 text-xs text-muted-foreground">
          A pesquisa com os colaboradores ainda não foi aberta.
        </p>
      )}
    </button>
  );
}

function ClienteKanbanComponent({
  unidades,
  onOpen,
}: {
  unidades: ClienteUnidade[];
  onOpen: (unidade: ClienteUnidade) => void;
}) {
  const colunas = useMemo(
    () =>
      COLUNAS.map((coluna) => ({
        ...coluna,
        unidades: unidades.filter((unidade) =>
          coluna.situacoes.includes(
            situacaoDaPesquisa(pesquisasDaUnidade(unidade)[0]?.pesquisa),
          ),
        ),
      })),
    [unidades],
  );

  return (
    <div className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-2 lg:grid lg:snap-none lg:grid-cols-4 lg:overflow-visible">
      {colunas.map((coluna) => (
        <section
          key={coluna.id}
          aria-label={coluna.label}
          className="w-[82%] shrink-0 snap-start rounded-xl bg-muted/50 p-2 sm:w-72 lg:w-auto lg:min-w-0"
        >
          <header className="flex items-center gap-2 px-1.5 pb-2 pt-1">
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: coluna.cor }}
            />
            <h3 className="min-w-0 flex-1 truncate text-sm font-semibold">
              {coluna.label}
            </h3>
            <span
              className={cn(
                "rounded px-1.5 text-xs tabular-nums",
                "bg-card text-muted-foreground",
              )}
            >
              {coluna.unidades.length}
            </span>
          </header>
          <div className="space-y-2">
            {coluna.unidades.length === 0 ? (
              <p className="px-2 py-6 text-center text-xs text-muted-foreground">
                Nenhuma unidade.
              </p>
            ) : (
              coluna.unidades.map((unidade) => (
                <UnidadeCard
                  key={unidade.id}
                  unidade={unidade}
                  onOpen={onOpen}
                />
              ))
            )}
          </div>
        </section>
      ))}
    </div>
  );
}

export const ClienteKanban = memo(ClienteKanbanComponent);
