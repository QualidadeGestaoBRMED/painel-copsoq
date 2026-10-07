"use client";

import { useEntrada } from "@/src/components/cliente/cliente-motion";
import { diasEntre, formatData, formatDataCurta, plural } from "@/src/components/cliente/cliente-status";
import { cn } from "@/src/lib/utils";
import type { ClientePesquisa } from "@/src/types/cliente";

const DIA = 86_400_000;

type Barra = {
  id: string;
  label: string;
  status: "concluida" | "atual" | "pendente";
  inicio: number;
  fim: number;
  // "Pesquisa finalizada" é um instante, não um período: vira marco na linha.
  marco: boolean;
};

export function temEvolucao(pesquisa: ClientePesquisa) {
  return pesquisa.etapas.some((etapa) => etapa.inicio);
}

// Linha do tempo das etapas da pesquisa (Gantt), com as datas reais do histórico.
// É a evolução que existe hoje: o snapshot só guarda o total atual de respostas,
// não a curva delas ao longo dos dias.
export function PesquisaEvolucao({ pesquisa, agora = Date.now() }: { pesquisa: ClientePesquisa; agora?: number }) {
  const entrou = useEntrada();
  const barras: Barra[] = pesquisa.etapas
    .filter((etapa) => etapa.inicio)
    .map((etapa) => {
      const inicio = new Date(etapa.inicio as string).getTime();
      const marco = etapa.id === "finalizado";
      const fim = marco ? inicio : etapa.fim ? new Date(etapa.fim).getTime() : etapa.status === "atual" ? agora : inicio;
      return { id: etapa.id, label: etapa.label, status: etapa.status, inicio, fim: Math.max(fim, inicio), marco };
    });

  if (barras.length === 0) return null;

  const concluida = pesquisa.status === "concluida";
  const inicioDominio = Math.min(...barras.map((barra) => barra.inicio));
  const fimDados = Math.max(...barras.map((barra) => barra.fim));
  const fimDominio = Math.max(concluida ? fimDados : Math.max(fimDados, agora), inicioDominio + DIA);
  // Um respiro de 3% nas pontas para a primeira barra e o marco final não colarem na borda.
  const respiro = (fimDominio - inicioDominio) * 0.03;
  const de = inicioDominio - respiro;
  const ate = fimDominio + respiro;
  const pos = (t: number) => ((t - de) / (ate - de)) * 100;

  const ticks = Array.from({ length: 5 }, (_, index) => inicioDominio + ((fimDominio - inicioDominio) * index) / 4);
  const mostrarHoje = !concluida && agora >= inicioDominio && agora <= ate;
  const totalDias = diasEntre(new Date(inicioDominio).toISOString(), concluida ? fimDados : agora);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm">
          <span className="font-semibold">{concluida ? `Finalizada em ${formatData(new Date(fimDados).toISOString())}` : `Iniciada há ${plural(totalDias, "dia", "dias")}`}</span>
          <span className="text-muted-foreground">
            {concluida
              ? ` · duração total de ${plural(totalDias, "dia", "dias")}`
              : ` · desde ${formatData(new Date(inicioDominio).toISOString())}`}
          </span>
        </p>
        <div className="flex items-center gap-4 text-[0.6875rem] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-4 rounded-sm bg-primary" /> Finalizada
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-4 rounded-sm bg-secondary" /> Em andamento
          </span>
        </div>
      </div>

      {/* Celular: cada etapa em duas linhas (nome e dias em cima, barra embaixo). A
          grade de três colunas não cabe e as datas do eixo se sobrepunham. */}
      <ol className="space-y-3.5 sm:hidden">
        {barras.map((barra, index) => {
          const dias = diasEntre(new Date(barra.inicio).toISOString(), barra.fim);
          return (
            <li key={barra.id}>
              <div className="flex items-baseline justify-between gap-3 text-xs">
                <span className={cn("min-w-0 truncate font-medium", barra.status === "atual" && "font-semibold text-primary")}>
                  {barra.label}
                </span>
                <span className="shrink-0 tabular-nums text-muted-foreground">
                  {barra.marco ? formatDataCurta(new Date(barra.inicio).toISOString()) : plural(dias, "dia", "dias")}
                </span>
              </div>
              <div className="relative mt-1.5 h-3 rounded-full bg-muted/60">
                {barra.marco ? (
                  <span
                    className={cn(
                      "absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[3px] bg-primary transition-[opacity,transform] duration-500 motion-reduce:transition-none",
                      entrou ? "opacity-100" : "opacity-0",
                    )}
                    style={{ left: `${pos(barra.inicio)}%`, transitionDelay: `${300 + index * 400}ms` }}
                  />
                ) : (
                  <span
                    className={cn(
                      "absolute inset-y-0 origin-left rounded-full transition-transform duration-[1200ms] ease-out motion-reduce:transition-none",
                      barra.status === "atual"
                        ? "bg-[linear-gradient(90deg,hsl(var(--secondary)),hsl(var(--secondary)/0.55))]"
                        : "bg-primary",
                    )}
                    style={{
                      left: `${pos(barra.inicio)}%`,
                      width: `max(0.75rem, ${pos(barra.fim) - pos(barra.inicio)}%)`,
                      transform: entrou ? "scaleX(1)" : "scaleX(0)",
                      transitionDelay: `${300 + index * 400}ms`,
                    }}
                  />
                )}
              </div>
            </li>
          );
        })}
        <li className="flex justify-between text-[0.625rem] tabular-nums text-muted-foreground">
          <span>{formatDataCurta(new Date(inicioDominio).toISOString())}</span>
          <span className={cn(mostrarHoje && "font-semibold uppercase tracking-wide text-primary")}>
            {mostrarHoje ? "Hoje" : formatDataCurta(new Date(fimDominio).toISOString())}
          </span>
        </li>
      </ol>

      <div className="hidden grid-cols-[minmax(0,180px)_minmax(0,1fr)_72px] gap-x-4 sm:grid">
        {/* Eixo de datas */}
        <span />
        <div className="relative h-5">
          {ticks.map((tick, index) => (
            <span
              key={tick}
              className={cn(
                "absolute top-0 whitespace-nowrap text-[0.625rem] tabular-nums text-muted-foreground",
                index === 0 ? "translate-x-0" : index === ticks.length - 1 ? "-translate-x-full" : "-translate-x-1/2",
              )}
              style={{ left: `${pos(tick)}%` }}
            >
              {formatDataCurta(new Date(tick).toISOString())}
            </span>
          ))}
        </div>
        <span />

        {barras.map((barra, index) => {
          const atraso = { transitionDelay: `${300 + index * 400}ms` };
          const dias = diasEntre(new Date(barra.inicio).toISOString(), barra.fim);
          return (
            <div key={barra.id} className="contents">
              <p
                className={cn(
                  "truncate py-2 text-xs font-medium",
                  barra.status === "atual" && "font-semibold text-primary",
                )}
                title={barra.label}
              >
                {barra.label}
              </p>
              <div className="relative py-2">
                <div className="absolute inset-y-0 left-0 right-0">
                  {ticks.map((tick) => (
                    <span key={tick} className="absolute inset-y-0 w-px bg-border/60" style={{ left: `${pos(tick)}%` }} />
                  ))}
                  {mostrarHoje ? (
                    <span className="absolute inset-y-0 w-px border-l border-dashed border-primary/60" style={{ left: `${pos(agora)}%` }} />
                  ) : null}
                </div>
                {barra.marco ? (
                  <span
                    className={cn(
                      "relative block h-3.5 w-3.5 -translate-x-1/2 rotate-45 rounded-[3px] bg-primary ring-2 ring-card transition-[opacity,transform] duration-500 ease-out motion-reduce:transition-none",
                      entrou ? "scale-100 opacity-100" : "scale-0 opacity-0",
                    )}
                    style={{ marginLeft: `${pos(barra.inicio)}%`, ...atraso }}
                    title={`Finalizada em ${formatData(new Date(barra.inicio).toISOString())}`}
                  />
                ) : (
                  <span
                    className={cn(
                      "relative block h-3.5 origin-left rounded-full transition-transform duration-[1200ms] ease-out motion-reduce:transition-none",
                      barra.status === "atual"
                        ? "bg-[linear-gradient(90deg,hsl(var(--secondary)),hsl(var(--secondary)/0.55))]"
                        : "bg-primary",
                    )}
                    style={{
                      marginLeft: `${pos(barra.inicio)}%`,
                      width: `max(0.875rem, ${pos(barra.fim) - pos(barra.inicio)}%)`,
                      transform: entrou ? "scaleX(1)" : "scaleX(0)",
                      ...atraso,
                    }}
                    title={`${formatData(new Date(barra.inicio).toISOString())} – ${
                      barra.status === "atual" ? "hoje" : formatData(new Date(barra.fim).toISOString())
                    }`}
                  />
                )}
              </div>
              <p className="py-2 text-right text-xs tabular-nums text-muted-foreground">
                {barra.marco ? formatDataCurta(new Date(barra.inicio).toISOString()) : plural(dias, "dia", "dias")}
              </p>
            </div>
          );
        })}

        {mostrarHoje ? (
          <>
            <span />
            <div className="relative h-4">
              <span
                className="absolute top-0.5 -translate-x-1/2 text-[0.625rem] font-semibold uppercase tracking-wide text-primary"
                style={{ left: `${pos(agora)}%` }}
              >
                Hoje
              </span>
            </div>
            <span />
          </>
        ) : null}
      </div>
    </div>
  );
}
