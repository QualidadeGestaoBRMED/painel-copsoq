"use client";

import { memo, useMemo, useState } from "react";

import { ChevronRight } from "lucide-react";

import { ParticipacaoCelula } from "@/src/components/cliente/cliente-quorum-resumo";
import {
  pesquisasDaUnidade,
  situacaoDaPesquisa,
  type PesquisaSituacao,
} from "@/src/components/cliente/cliente-status";
import { cn } from "@/src/lib/utils";
import type { ClienteUnidade } from "@/src/types/cliente";

const numero = new Intl.NumberFormat("pt-BR");

// Mesmas etapas das abas e do gráfico de situação, na ordem da jornada.
// Cards visíveis por coluna antes do "Ver mais".
const LIMITE = 5;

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
    label: "Finalizadas",
    situacoes: ["concluida"],
    cor: "#00667C",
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
          <span className="inline-block max-w-full truncate rounded bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
            {pesquisa.faseLabel}
          </span>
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
  situacoes,
  onOpen,
}: {
  unidades: ClienteUnidade[];
  // Situações da aba em uso: só as colunas dela aparecem. Null mostra todas.
  situacoes: PesquisaSituacao[] | null;
  onOpen: (unidade: ClienteUnidade) => void;
}) {
  const [abertas, setAbertas] = useState<Record<string, boolean>>({});
  const colunas = useMemo(
    () =>
      COLUNAS.filter((coluna) => !situacoes || coluna.situacoes.some((item) => situacoes.includes(item))).map((coluna) => ({
        ...coluna,
        unidades: unidades.filter((unidade) =>
          coluna.situacoes.includes(
            situacaoDaPesquisa(pesquisasDaUnidade(unidade)[0]?.pesquisa),
          ),
        ),
      })),
    [unidades, situacoes],
  );

  return (
    <div
      className="-mx-1 flex snap-x items-start gap-3 overflow-x-auto px-1 pb-2 lg:mx-0 lg:grid lg:snap-none lg:gap-4 lg:overflow-visible lg:px-0"
      style={{
        gridTemplateColumns: `repeat(${colunas.length}, minmax(0, 1fr))`,
        maxWidth: colunas.length < 3 ? colunas.length * 460 : undefined,
      }}
    >
      {colunas.map((coluna) => (
        <section
          key={coluna.id}
          aria-label={coluna.label}
          className="w-[82%] shrink-0 snap-start rounded-xl bg-[#eaeef0] p-3 sm:w-72 lg:w-auto lg:min-w-0"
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
                Nenhuma unidade nesta etapa.
              </p>
            ) : (
              (abertas[coluna.id] ? coluna.unidades : coluna.unidades.slice(0, LIMITE)).map((unidade) => (
                <UnidadeCard
                  key={unidade.id}
                  unidade={unidade}
                  onOpen={onOpen}
                />
              ))
            )}
          </div>
          {coluna.unidades.length > LIMITE ? (
            <button
              type="button"
              onClick={() => setAbertas((atual) => ({ ...atual, [coluna.id]: !atual[coluna.id] }))}
              className="mt-2 w-full rounded-lg border border-dashed border-border bg-card py-2 text-sm font-medium text-primary transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {abertas[coluna.id] ? "Ver menos" : `Ver mais (${coluna.unidades.length - LIMITE})`}
            </button>
          ) : null}
        </section>
      ))}
    </div>
  );
}

export const ClienteKanban = memo(ClienteKanbanComponent);
