"use client";

import { Check, Info } from "lucide-react";

import { BarraAnimada, Contagem, useContagem, useEntrada } from "@/src/components/cliente/cliente-motion";
import { plural } from "@/src/components/cliente/cliente-status";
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
    <div className="relative h-24 w-24 shrink-0 self-center sm:h-[8.75rem] sm:w-[8.75rem] md:self-auto">
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
        <circle cx="60" cy="60" r={raio} fill="none" strokeWidth="10" className="stroke-[#eceff1]" />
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
            "stroke-primary",
          )}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-display text-2xl font-bold leading-none tabular-nums text-primary sm:text-[1.875rem]">
          {exibido}%
        </span>
        <span className="mt-1 text-[0.625rem] leading-tight text-muted-foreground sm:text-[0.6875rem]">
          do quórum de
          <br />
          participação
        </span>
      </div>
    </div>
  );
}

// Texto de apoio num ícone: aparece no hover e no foco do teclado.
export function Dica({ texto, rotulo }: { texto: React.ReactNode; rotulo?: string }) {
  return (
    <span className="group relative inline-flex cursor-help text-muted-foreground/70" tabIndex={0} aria-label={rotulo ?? (typeof texto === "string" ? texto : undefined)}>
      <Info className="h-3.5 w-3.5" aria-hidden="true" />
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-[calc(100%+0.5rem)] left-1/2 z-10 w-60 -translate-x-1/2 rounded-lg bg-foreground px-3 py-2 text-xs font-normal normal-case leading-snug tracking-normal text-background opacity-0 transition-opacity group-hover:opacity-100 group-focus:opacity-100"
      >
        {texto}
      </span>
    </span>
  );
}

export function QuorumResumoNumeros({ quorum }: { quorum: ClienteQuorum }) {
  const taxa = quorum.totalColaboradores > 0 ? Math.round((quorum.totalRespostas / quorum.totalColaboradores) * 100) : 0;
  const ghesOk = quorum.ghes.filter((ghe) => ghe.atingido).length;
  const itens: Array<{ label: string; value: React.ReactNode; dica?: string }> = [
    { label: "Respostas recebidas", value: <Contagem valor={quorum.totalRespostas} /> },
    { label: "Colaboradores convidados", value: <Contagem valor={quorum.totalColaboradores} /> },
    { label: "Taxa de resposta", value: <Contagem valor={taxa} sufixo="%" /> },
    {
      label: "GHEs com quórum atingido",
      dica: "GHE (Grupo Homogêneo de Exposição): grupo de colaboradores expostos a riscos semelhantes.",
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
          <dt className="flex items-center gap-1 text-[0.6875rem] font-medium uppercase tracking-wide text-muted-foreground">
            {item.label}
            {item.dica ? <Dica texto={item.dica} /> : null}
          </dt>
          <dd className="mt-1 font-display text-[1.3125rem] font-semibold leading-none tabular-nums">{item.value}</dd>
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
          "Todos os grupos atingiram o quórum de participação. A pesquisa teve respostas suficientes para a análise."
        ) : !coletaAberta ? (
          <>
            <strong className="font-semibold">Coleta finalizada.</strong>{" "}
            <span className="text-muted-foreground">
              A pesquisa recebeu {plural(quorum.totalRespostas, "resposta", "respostas")} de{" "}
              {plural(quorum.totalColaboradores, "colaborador convidado", "colaboradores convidados")} e seguiu às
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

// Um grupo por linha: nome, barra de respostas sobre convidados, contagem e o estado do quórum.
// Com a coleta aberta, GHEs com pendência primeiro: é onde o cliente precisa agir.
export function QuorumGhes({ quorum, coletaAberta }: { quorum: ClienteQuorum; coletaAberta: boolean }) {
  const ghes = coletaAberta
    ? [...quorum.ghes].sort((a, b) => {
        if (a.atingido !== b.atingido) return a.atingido ? 1 : -1;
        return b.meta - Math.min(b.respostas, b.meta) - (a.meta - Math.min(a.respostas, a.meta));
      })
    : quorum.ghes;

  return (
    <ul className="grid gap-3">
      {ghes.map((ghe, index) => {
        const percentual = ghe.colaboradores > 0 ? Math.min(100, (ghe.respostas / ghe.colaboradores) * 100) : 0;
        return (
          <li
            key={ghe.nome}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 text-[0.8125rem] sm:grid-cols-[minmax(0,150px)_minmax(0,1fr)_60px_120px] sm:gap-3"
          >
            <span className="truncate" title={ghe.nome}>
              {ghe.nome}
            </span>
            {/* No celular a barra desce para a linha de baixo, de ponta a ponta. */}
            <BarraAnimada
              className="col-span-2 row-start-2 h-2 sm:col-span-1 sm:row-start-auto"
              value={percentual}
              atraso={300 + index * 80}
              indicatorClassName={ghe.atingido ? "bg-primary" : "bg-[#9bbcc4]"}
            />
            <span className="text-right tabular-nums text-muted-foreground">
              {numero.format(ghe.respostas)} / {numero.format(ghe.colaboradores)}
            </span>
            <span className={cn("text-right text-xs sm:text-left", ghe.atingido ? "font-medium text-primary" : "text-muted-foreground")}>
              {ghe.atingido ? "Quórum atingido" : "Abaixo do quórum"}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
