"use client";

import { Check, Info } from "lucide-react";

import { BarraAnimada, Contagem, useContagem, useEntrada } from "@/src/components/cliente/cliente-motion";
import { plural } from "@/src/components/cliente/cliente-status";
import { severidadeGhe } from "@/src/core/services/cliente-narrativa.service";
import { cn } from "@/src/lib/utils";
import type { ClienteQuorum } from "@/src/types/cliente";

const numero = new Intl.NumberFormat("pt-BR");

export function ParticipacaoRing({ percentual, atingido }: { percentual: number; atingido: boolean }) {
  const entrou = useEntrada();
  const exibido = useContagem(percentual, 1800);
  const raio = 52;
  const circunferencia = 2 * Math.PI * raio;
  const preenchido = (Math.min(100, Math.max(0, percentual)) / 100) * circunferencia;
  return (
    <div className="relative h-24 w-24 shrink-0 self-center sm:h-36 sm:w-36 md:self-auto">
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
        <circle cx="60" cy="60" r={raio} fill="none" strokeWidth="10" className="stroke-muted" />
        <circle
          cx="60"
          cy="60"
          r={raio}
          fill="none"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={`${entrou ? preenchido : 0} ${circunferencia}`}
          className={cn(
            "transition-[stroke-dasharray] duration-[1800ms] ease-out motion-reduce:transition-none",
            atingido ? "stroke-primary" : "stroke-secondary",
          )}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className={cn("text-2xl font-bold leading-none tabular-nums sm:text-3xl", atingido ? "text-primary" : "text-foreground")}>
          {exibido}%
        </span>
        <span className="mt-1 text-[0.625rem] leading-tight text-muted-foreground sm:text-[0.6875rem]">
          da participação
          <br />
          mínima
        </span>
      </div>
    </div>
  );
}

export function QuorumResumoNumeros({ quorum }: { quorum: ClienteQuorum }) {
  const taxa = quorum.totalColaboradores > 0 ? Math.round((quorum.totalRespostas / quorum.totalColaboradores) * 100) : 0;
  const ghesOk = quorum.ghes.filter((ghe) => ghe.atingido).length;
  const itens = [
    { label: "Respostas recebidas", value: <Contagem valor={quorum.totalRespostas} /> },
    { label: "Colaboradores convidados", value: <Contagem valor={quorum.totalColaboradores} /> },
    { label: "Taxa de resposta", value: <Contagem valor={taxa} sufixo="%" /> },
    {
      label: "GHEs completos",
      value: (
        <>
          <Contagem valor={ghesOk} /> de {quorum.ghes.length}
        </>
      ),
    },
  ];
  return (
    <dl className="grid flex-1 grid-cols-2 gap-x-6 gap-y-4">
      {itens.map((item) => (
        <div key={item.label}>
          <dt className="text-[0.6875rem] font-semibold uppercase tracking-wide text-muted-foreground">{item.label}</dt>
          <dd className="mt-1 text-xl font-bold leading-none tabular-nums">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function QuorumExplicacao({ quorum, coletaAberta }: { quorum: ClienteQuorum; coletaAberta: boolean }) {
  const faltam = Math.max(0, quorum.respostasNecessarias - quorum.respostasConsideradas);
  const pendentes = quorum.ghes.filter((ghe) => !ghe.atingido).length;
  const destaque = quorum.atingido || !coletaAberta;
  return (
    <div
      className={cn(
        "flex items-start gap-2.5 rounded-md px-3 py-2.5 text-xs leading-relaxed",
        destaque ? "bg-primary/10 text-primary" : "bg-secondary/15 text-foreground",
      )}
    >
      {destaque ? (
        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={3} />
      ) : (
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
      )}
      <p>
        {quorum.atingido ? (
          "Todos os grupos atingiram a participação mínima. A pesquisa teve respostas suficientes para a análise."
        ) : !coletaAberta ? (
          <>
            <strong className="font-semibold">Coleta encerrada.</strong>{" "}
            <span className="text-muted-foreground">
              A pesquisa recebeu {plural(quorum.totalRespostas, "resposta", "respostas")} de{" "}
              {plural(quorum.totalColaboradores, "colaborador convidado", "colaboradores convidados")} e seguiu para as
              próximas etapas.
            </span>
          </>
        ) : (
          <>
            <strong className="font-semibold">
              Faltam {plural(faltam, "resposta", "respostas")} em {plural(pendentes, "grupo", "grupos")}.
            </strong>{" "}
            <span className="text-muted-foreground">
              Cada grupo de exposição (GHE) tem um mínimo próprio, e respostas a mais em um grupo não compensam a falta
              em outro.
            </span>
          </>
        )}
      </p>
    </div>
  );
}

// Escala do relatório semanal COPSOQ, aplicada às barras de GHE com a coleta aberta.
const COR_SEVERIDADE = { ok: "bg-primary", atencao: "bg-primary", prioridade: "bg-aviso", critico: "bg-critico" } as const;
const TEXTO_SEVERIDADE = { ok: "text-primary", atencao: "text-foreground", prioridade: "text-aviso", critico: "text-critico" } as const;

export function ESCALA_LEGENDA() {
  return (
    <div className="flex flex-wrap gap-4 text-[0.6875rem] text-muted-foreground">
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2 w-2 rounded-full bg-primary" /> Ritmo adequado
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2 w-2 rounded-full bg-aviso" /> Precisa de reforço
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2 w-2 rounded-full bg-critico" /> Crítico
      </span>
    </div>
  );
}

// Com a coleta aberta, GHEs com pendência primeiro: é onde o cliente precisa agir.
// Encerrada, a ordem volta a ser a dos grupos e a coluna só registra como ficou.
export function QuorumGhes({ quorum, coletaAberta }: { quorum: ClienteQuorum; coletaAberta: boolean }) {
  const ghes = coletaAberta
    ? [...quorum.ghes].sort((a, b) => {
        if (a.atingido !== b.atingido) return a.atingido ? 1 : -1;
        return b.meta - Math.min(b.respostas, b.meta) - (a.meta - Math.min(a.respostas, a.meta));
      })
    : quorum.ghes;

  return (
    <ul className="grid gap-x-10 lg:grid-cols-2">
      {ghes.map((ghe, index) => {
        const faltam = Math.max(0, ghe.meta - ghe.respostas);
        const percentual = ghe.meta > 0 ? (Math.min(ghe.respostas, ghe.meta) / ghe.meta) * 100 : 100;
        const severidade = coletaAberta ? severidadeGhe(ghe) : "ok";
        return (
          <li
            key={ghe.nome}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 border-b border-border/70 py-2.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_auto] sm:gap-4"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-medium" title={ghe.nome}>
                {ghe.nome}
              </p>
              <p className="text-[0.6875rem] text-muted-foreground">
                {plural(ghe.colaboradores, "colaborador", "colaboradores")}
              </p>
            </div>
            {/* No celular a barra desce para a linha de baixo, de ponta a ponta. */}
            <BarraAnimada
              className="col-span-2 row-start-2 h-1.5 sm:col-span-1 sm:row-start-auto"
              value={percentual}
              atraso={300 + index * 80}
              indicatorClassName={COR_SEVERIDADE[severidade]}
            />
            <div className="w-28 text-right text-xs">
              {ghe.atingido ? (
                <span className="inline-flex items-center gap-1 font-semibold text-primary">
                  <Check className="h-3 w-3" strokeWidth={3} />
                  Completo
                </span>
              ) : coletaAberta ? (
                <span className={cn("font-semibold", TEXTO_SEVERIDADE[severidade])}>Faltam {faltam}</span>
              ) : (
                <span className="font-semibold">{numero.format(ghe.respostas)} {ghe.respostas === 1 ? "resposta" : "respostas"}</span>
              )}
              <p className="tabular-nums text-muted-foreground">
                {numero.format(ghe.respostas)} de {numero.format(ghe.meta)} mín.
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
