"use client";

import { useState } from "react";

import { X } from "lucide-react";

import { useEntrada } from "@/src/components/cliente/cliente-motion";
import { cn } from "@/src/lib/utils";

type Barra = { rotulo: string; valor: number };

export type QuandoRespondemDados = {
  // Percentual das respostas por dia da semana (Seg a Dom) e por período do dia.
  dias: Barra[];
  periodos: Barra[];
  // Dias da semana dentro de cada período (cada lista soma 100%): é o que o gráfico de
  // colunas mostra quando um período é selecionado.
  diasPorPeriodo: Record<string, Barra[]>;
};

const DIAS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

// MOCK: ainda não há origem para o horário das respostas. Troque pelos dados reais da API.
export const QUANDO_RESPONDEM_MOCK: QuandoRespondemDados = {
  dias: [
    { rotulo: "Seg", valor: 18 },
    { rotulo: "Ter", valor: 23 },
    { rotulo: "Qua", valor: 21 },
    { rotulo: "Qui", valor: 13 },
    { rotulo: "Sex", valor: 16 },
    { rotulo: "Sáb", valor: 5 },
    { rotulo: "Dom", valor: 3 },
  ],
  periodos: [
    { rotulo: "Manhã", valor: 44 },
    { rotulo: "Tarde", valor: 35 },
    { rotulo: "Noite", valor: 21 },
  ],
  diasPorPeriodo: {
    Manhã: [20, 26, 22, 12, 14, 4, 2].map((valor, index) => ({ rotulo: DIAS[index], valor })),
    Tarde: [16, 21, 20, 14, 21, 5, 3].map((valor, index) => ({ rotulo: DIAS[index], valor })),
    Noite: [16, 18, 20, 14, 16, 9, 7].map((valor, index) => ({ rotulo: DIAS[index], valor })),
  },
};

const DIA_POR_EXTENSO: Record<string, string> = {
  Seg: "Segunda",
  Ter: "Terça",
  Qua: "Quarta",
  Qui: "Quinta",
  Sex: "Sexta",
  Sáb: "Sábado",
  Dom: "Domingo",
};

const numero = new Intl.NumberFormat("pt-BR");
// Quantidade de respostas que uma porcentagem representa sobre uma base.
const quantidade = (percentual: number, base: number | null) => (base === null ? null : Math.round((percentual / 100) * base));

const maior = (barras: Barra[]) => barras.reduce((top, item) => (item.valor > top.valor ? item : top), barras[0]);

// Cada coluna é o total do dia (cinza). Com um período selecionado, a parte dele dentro do dia
// preenche a coluna em azul-petróleo e o número passa a ser essa parte; sem seleção, só o dia
// de maior volume é preenchido.
function Colunas({
  dias,
  parte,
  destaque,
  selecionado,
  onSelect,
  total,
}: {
  total: number | null;
  dias: Barra[];
  parte: Barra[] | null;
  destaque: string;
  selecionado: string | null;
  onSelect: (dia: string) => void;
}) {
  const entrou = useEntrada();
  const teto = Math.max(...dias.map((dia) => dia.valor), 1);

  return (
    <div role="group" aria-label="Respostas por dia da semana, em percentual" className="flex h-36 items-end gap-1.5 border-b border-border sm:h-44 sm:gap-3">
      {dias.map((dia, index) => {
        const ativo = dia.rotulo === destaque;
        const valorParte = parte?.[index]?.valor ?? 0;
        const preenchimento = parte ? (dia.valor > 0 ? (valorParte / dia.valor) * 100 : 0) : ativo ? 100 : 0;
        return (
          <button
            key={dia.rotulo}
            type="button"
            aria-pressed={selecionado === dia.rotulo}
            aria-label={`${DIA_POR_EXTENSO[dia.rotulo] ?? dia.rotulo}: ${parte ? valorParte : dia.valor}%${total !== null ? `, ${quantidade(parte ? valorParte : dia.valor, total)} respostas` : ""}`}
            onClick={() => onSelect(dia.rotulo)}
            className="flex h-full min-w-0 flex-1 cursor-pointer flex-col items-center justify-end rounded-t focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <span className={cn("mb-1.5 text-[0.6875rem] font-semibold tabular-nums sm:text-xs", ativo ? "text-primary" : "text-muted-foreground")}>
              {parte ? valorParte : dia.valor}%
              {total !== null ? (
                <span className="block text-center text-[0.625rem] font-normal text-muted-foreground">
                  {numero.format(quantidade(parte ? valorParte : dia.valor, total) ?? 0)}
                </span>
              ) : null}
            </span>
            <div
              className="relative w-full max-w-10 overflow-hidden rounded-t bg-border transition-[height] duration-[1000ms] ease-out motion-reduce:transition-none"
              style={{
                height: entrou ? `${(dia.valor / teto) * 78}%` : "0%",
                transitionDelay: `${index * 70}ms`,
              }}
            >
              <span
                className="absolute inset-x-0 bottom-0 bg-primary transition-[height] duration-[700ms] ease-out motion-reduce:transition-none"
                style={{ height: `${entrou ? preenchimento : 0}%` }}
              />
            </div>
          </button>
        );
      })}
    </div>
  );
}

function RotulosDias({ dias, destaque }: { dias: Barra[]; destaque: string }) {
  return (
    <div className="mt-2 flex gap-1.5 sm:gap-3" aria-hidden="true">
      {dias.map((dia) => (
        <span
          key={dia.rotulo}
          className={cn("min-w-0 flex-1 text-center text-[0.6875rem] sm:text-xs", dia.rotulo === destaque ? "font-semibold text-primary" : "text-muted-foreground")}
        >
          {dia.rotulo}
        </span>
      ))}
    </div>
  );
}

function BarraPeriodos({
  periodos,
  destaque,
  selecionado,
  onSelect,
  base,
}: {
  base: number | null;
  periodos: Barra[];
  destaque: string;
  selecionado: string | null;
  onSelect: (periodo: string) => void;
}) {
  const entrou = useEntrada();
  return (
    <div role="group" aria-label="Respostas por período do dia, em percentual" className="flex h-16 gap-0.5 overflow-hidden rounded-md sm:h-14">
      {periodos.map((periodo, index) => {
        const ativo = periodo.rotulo === destaque;
        return (
          <button
            key={periodo.rotulo}
            type="button"
            aria-pressed={selecionado === periodo.rotulo}
            onClick={() => onSelect(periodo.rotulo)}
            className={cn(
              "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-1 flex min-w-0 flex-col items-center justify-center px-1 text-[0.6875rem] leading-tight font-semibold transition-[flex-grow] sm:flex-row sm:gap-1 sm:px-2 sm:text-xs duration-[1000ms] ease-out motion-reduce:transition-none",
              ativo ? "bg-primary text-primary-foreground" : index % 2 === 0 ? "bg-muted text-foreground" : "bg-border text-foreground",
            )}
            style={{ flexGrow: entrou ? periodo.valor : 0, flexBasis: 0, transitionDelay: `${index * 120}ms` }}
          >
            <span className="max-w-full truncate">{periodo.rotulo}</span>
            <span className="tabular-nums">{periodo.valor}%</span>
            {base !== null ? (
              <span className="font-normal tabular-nums opacity-80 sm:before:content-['·_']">
                {numero.format(quantidade(periodo.valor, base) ?? 0)}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function QuandoRespondem({
  dados = QUANDO_RESPONDEM_MOCK,
  totalRespostas = null,
}: {
  dados?: QuandoRespondemDados;
  // Respostas recebidas na pesquisa: com ele, cada porcentagem ganha a quantidade correspondente.
  totalRespostas?: number | null;
}) {
  // Período e dia se filtram entre si. Período: cada coluna passa a mostrar só a parte do dia
  // que cai nele. Dia: a barra de períodos passa a mostrar como aquele dia se divide.
  const [periodo, setPeriodo] = useState<string | null>(null);
  const [dia, setDia] = useState<string | null>(null);
  const dias = dados.dias;
  const shareDoPeriodo = (rotulo: string) => (dados.periodos.find((item) => item.rotulo === rotulo)?.valor ?? 0) / 100;
  // Respostas (em % do total) de um dia dentro de um período.
  const dentro = (rotuloPeriodo: string, indiceDia: number) =>
    shareDoPeriodo(rotuloPeriodo) * (dados.diasPorPeriodo[rotuloPeriodo]?.[indiceDia]?.valor ?? 0);

  const parte = periodo
    ? dias.map((item, index) => ({ rotulo: item.rotulo, valor: Math.min(item.valor, Math.round(dentro(periodo, index))) }))
    : null;

  const indiceDia = dia ? dias.findIndex((item) => item.rotulo === dia) : -1;
  const periodos =
    indiceDia >= 0
      ? (() => {
          const brutos = dados.periodos.map((item) => ({ rotulo: item.rotulo, valor: dentro(item.rotulo, indiceDia) }));
          const soma = brutos.reduce((acc, item) => acc + item.valor, 0) || 1;
          return brutos.map((item) => ({ rotulo: item.rotulo, valor: Math.round((item.valor / soma) * 100) }));
        })()
      : dados.periodos;

  const diaTop = dia ? { rotulo: dia } : maior(parte ?? dias);
  const periodoTop = periodo ? { rotulo: periodo } : maior(periodos);
  // De quanto é cada porcentagem: sempre dito na tela, porque muda com o filtro.
  const nomeDia = dia ? (DIA_POR_EXTENSO[dia] ?? dia).toLowerCase() : null;
  const baseDePeriodos = indiceDia >= 0 ? quantidade(dias[indiceDia].valor, totalRespostas) : totalRespostas;
  const de = (base: number | null) => (base !== null ? ` (${numero.format(base)} respostas)` : "");
  const baseDias = periodo
    ? `Parte de cada dia que cai em ${periodo.toLowerCase()}, em % do total de respostas${de(totalRespostas)}. A coluna cinza é o dia inteiro.`
    : `% do total de respostas recebidas${de(totalRespostas)}, por dia da semana.`;
  const basePeriodos = nomeDia
    ? `% das respostas de ${nomeDia}${de(baseDePeriodos)}, por período do dia.`
    : `% do total de respostas recebidas${de(totalRespostas)}, por período do dia.`;
  const preposicao = periodoTop.rotulo === "Manhã" ? "de manhã" : periodoTop.rotulo === "Tarde" ? "à tarde" : "à noite";

  return (
    <section className="rounded-lg border border-border bg-card px-4 py-6 sm:px-6 sm:py-8">
      <header>
        <div className="min-w-0 max-w-2xl">
          <span className="font-display text-[0.71875rem] font-semibold uppercase tracking-[0.16em] text-primary">
            Quando respondem
          </span>
          <h3 className="mt-2.5 font-display text-2xl font-light leading-[1.25] text-foreground sm:text-[1.75rem]">
            <b className="font-semibold">
              {DIA_POR_EXTENSO[diaTop.rotulo] ?? diaTop.rotulo} {preposicao}
            </b>{" "}
            é quando a sua equipe mais responde.
          </h3>
          <p className="mt-2 text-sm text-muted-foreground">
            Use essa janela para programar os próximos disparos e os lembretes da liderança.
          </p>
        </div>
      </header>

      <div className="mt-8 grid gap-8 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] md:gap-12">
        <div>
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="text-[0.6875rem] font-semibold uppercase tracking-wide text-muted-foreground">Dia da semana</p>
            {dia ? (
              <button
                type="button"
                onClick={() => setDia(null)}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                Limpar filtro <X className="h-3 w-3" />
              </button>
            ) : (
              <span className="text-xs text-muted-foreground">Clique para filtrar</span>
            )}
          </div>
          <Colunas
            total={totalRespostas}
            dias={dias}
            parte={parte}
            destaque={diaTop.rotulo}
            selecionado={dia}
            onSelect={(proximo) => setDia((atual) => (atual === proximo ? null : proximo))}
          />
          <RotulosDias dias={dias} destaque={diaTop.rotulo} />
          <p className="mt-3 text-xs text-muted-foreground">{baseDias}</p>
        </div>
        <div className="md:self-start">
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="text-[0.6875rem] font-semibold uppercase tracking-wide text-muted-foreground">Período do dia</p>
            {periodo ? (
              <button
                type="button"
                onClick={() => setPeriodo(null)}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                Limpar filtro <X className="h-3 w-3" />
              </button>
            ) : (
              <span className="text-xs text-muted-foreground">Clique para filtrar</span>
            )}
          </div>
          <BarraPeriodos
            base={baseDePeriodos}
            periodos={periodos}
            destaque={periodoTop.rotulo}
            selecionado={periodo}
            onSelect={(proximo) => setPeriodo((atual) => (atual === proximo ? null : proximo))}
          />
          <p className="mt-3 text-xs text-muted-foreground">{basePeriodos}</p>
        </div>
      </div>

      <p className="mt-6 border-t border-border pt-3 text-[0.6875rem] text-muted-foreground">
        Dados de exemplo: o horário das respostas ainda não vem da pesquisa.
      </p>
    </section>
  );
}
