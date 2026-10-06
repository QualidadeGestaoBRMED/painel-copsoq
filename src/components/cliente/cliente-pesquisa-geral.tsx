"use client";

import { Check, ClipboardList } from "lucide-react";

import { useEntrada } from "@/src/components/cliente/cliente-motion";
import { QuandoRespondem } from "@/src/components/cliente/cliente-quando-respondem";
import { PesquisaEvolucao, temEvolucao } from "@/src/components/cliente/cliente-pesquisa-evolucao";
import {
  ParticipacaoRing,
  QuorumExplicacao,
  QuorumGhes,
  QuorumResumoNumeros,
} from "@/src/components/cliente/cliente-quorum";
import {
  FaixaPonto,
  FaixasLegenda,
  faixaPorId,
  type Faixa,
} from "@/src/components/cliente/cliente-faixas";
import { etapaDataLabel } from "@/src/components/cliente/cliente-status";
import { reforcoPorSeveridade, type ReforcoAgrupado } from "@/src/core/services/cliente-narrativa.service";
import { normalizeText } from "@/src/core/utils/normalize";
import { cn } from "@/src/lib/utils";
import type { ClienteEtapa, ClientePesquisa } from "@/src/types/cliente";

function Marcador({ status }: { status: ClienteEtapa["status"] }) {
  if (status === "concluida") {
    return (
      <span className="relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
        <Check className="h-3.5 w-3.5" strokeWidth={3} />
      </span>
    );
  }
  if (status === "atual") {
    return (
      <span className="relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-primary bg-card">
        <span className="h-2.5 w-2.5 rounded-full bg-secondary" />
      </span>
    );
  }
  return <span className="relative z-10 h-6 w-6 shrink-0 rounded-full border-2 border-border bg-card" />;
}

// Etapas da pesquisa na horizontal (vertical no celular). Só a próxima etapa
// ganha rótulo: "A iniciar" embaixo de "Encerramento" lia como contradição.
export function PesquisaStepper({ etapas }: { etapas: ClienteEtapa[] }) {
  const entrou = useEntrada();
  const proxima = etapas.findIndex((etapa) => etapa.status === "pendente");
  return (
    <ol className="flex flex-col gap-4 sm:flex-row sm:gap-0">
      {etapas.map((etapa, index) => {
        const ultima = index === etapas.length - 1;
        return (
          <li key={etapa.id} className="relative flex gap-3 sm:flex-1 sm:flex-col sm:items-center sm:gap-2 sm:text-center">
            {!ultima ? (
              <span className="absolute left-[0.6875rem] top-6 h-[calc(100%-0.5rem)] w-0.5 bg-border sm:left-1/2 sm:top-[0.6875rem] sm:h-0.5 sm:w-full">
                {etapa.status === "concluida" ? (
                  <span
                    className="absolute inset-0 origin-top bg-primary transition-transform duration-[800ms] ease-out motion-reduce:transition-none sm:origin-left"
                    style={{ transform: entrou ? "scale(1)" : "scale(0)", transitionDelay: `${index * 300}ms` }}
                  />
                ) : null}
              </span>
            ) : null}
            <Marcador status={etapa.status} />
            <div className="min-w-0 sm:px-2">
              <p
                className={cn(
                  "text-sm font-medium leading-tight",
                  etapa.status === "pendente" && "text-muted-foreground",
                  etapa.status === "atual" && "font-semibold text-primary",
                )}
              >
                {etapa.label}
              </p>
              <p className="mt-0.5 text-[0.6875rem] text-muted-foreground">
                {etapa.status !== "pendente" ? etapaDataLabel(etapa) : index === proxima ? "Próxima etapa" : " "}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function Secao({ title, description, aside, children }: { title: string; description?: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-border bg-card">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-border px-4 py-3 sm:px-6">
        <div>
          <h3 className="text-sm font-semibold">{title}</h3>
          {description ? <p className="mt-0.5 text-xs text-muted-foreground">{description}</p> : null}
        </div>
        {aside}
      </header>
      <div className="px-4 py-4 sm:px-6">{children}</div>
    </section>
  );
}

// A urgência do reforço é dita pela faixa do quórum em que o grupo está, não por um rótulo à parte.
const FAIXA_DO_REFORCO: Record<ReforcoAgrupado["severidade"], Faixa> = { critico: "0", prioridade: "40", atencao: "70" };

// Ideia do relatório semanal: além de mostrar quem está atrás, dizer o que fazer com cada grupo.
function OndeReforcar({ pesquisa }: { pesquisa: ClientePesquisa }) {
  const grupos = reforcoPorSeveridade(pesquisa);
  if (grupos.length === 0) return null;
  return (
    <Secao
      title="Onde reforçar a comunicação"
      description="Do mais urgente ao menos. O reforço é de mobilização dos grupos, não de cobrança individual."
    >
      <ul className="divide-y divide-border/70">
        {grupos.map((grupo) => {
          const faixa = faixaPorId(FAIXA_DO_REFORCO[grupo.severidade]);
          const setores = Array.from(
            new Set(
              grupo.ghes.flatMap((ghe) => ghe.setores.filter((setor) => normalizeText(setor) !== normalizeText(ghe.nome))),
            ),
          );
          return (
            <li key={grupo.severidade} className="grid gap-3 py-3.5 md:grid-cols-[minmax(0,240px)_minmax(0,1fr)_minmax(0,1fr)] md:gap-6">
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1.5 rounded-md bg-muted px-2 py-0.5 text-xs font-semibold">
                  <FaixaPonto cor={faixa.cor} />
                  {faixa.label}
                </span>
                <p className="mt-1.5 text-sm font-medium">{grupo.ghes.map((ghe) => ghe.nome).join(", ")}</p>
                {setores.length > 0 ? <p className="truncate text-xs text-muted-foreground">{setores.join(" · ")}</p> : null}
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Faltam {grupo.faltam} {grupo.faltam === 1 ? "resposta" : "respostas"}
                </p>
              </div>
              <div>
                <p className="text-[0.6875rem] font-semibold uppercase tracking-wide text-muted-foreground">O que fazer</p>
                <p className="mt-1 text-sm">{grupo.acao}</p>
              </div>
              <div>
                <p className="text-[0.6875rem] font-semibold uppercase tracking-wide text-muted-foreground">Mensagem-chave</p>
                <p className="mt-1 text-sm">{grupo.mensagem}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </Secao>
  );
}

export function PesquisaGeral({ pesquisa }: { pesquisa: ClientePesquisa }) {
  const quorum = pesquisa.quorum;
  return (
    <div className="space-y-4">
      <section className="rounded-lg border border-border bg-card">
        <div className="bg-muted/30 p-4 sm:p-6">
          {quorum ? (
            <div className="flex flex-col gap-5 sm:gap-8 md:flex-row md:items-center">
              <ParticipacaoRing percentual={quorum.percentual} atingido={quorum.atingido || !pesquisa.coletaAberta} />
              <div className="min-w-0 flex-1 space-y-5">
                <QuorumResumoNumeros quorum={quorum} />
                <QuorumExplicacao quorum={quorum} coletaAberta={pesquisa.coletaAberta} />
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3 text-sm text-muted-foreground">
              <ClipboardList className="h-5 w-5 text-primary" />
              A participação aparece aqui assim que as primeiras respostas chegarem.
            </div>
          )}
        </div>
        <div className="border-t border-border px-4 py-5 sm:px-6">
          <p className="mb-4 text-[0.6875rem] font-semibold uppercase tracking-wide text-muted-foreground">Etapas da pesquisa</p>
          <PesquisaStepper etapas={pesquisa.etapas} />
        </div>
      </section>

      {quorum && quorum.ghes.length > 0 ? (
        <Secao
          title="Participação por grupo (GHE)"
          description={
            pesquisa.coletaAberta
              ? "Os grupos com respostas pendentes aparecem primeiro. O quórum fecha por grupo, nunca pela média geral."
              : "Como cada grupo terminou a coleta."
          }
          aside={pesquisa.coletaAberta ? <FaixasLegenda /> : null}
        >
          <QuorumGhes quorum={quorum} coletaAberta={pesquisa.coletaAberta} />
        </Secao>
      ) : null}

      <OndeReforcar pesquisa={pesquisa} />

      <QuandoRespondem totalRespostas={quorum?.totalRespostas ?? null} />

      {temEvolucao(pesquisa) ? (
        <Secao
          title="Evolução da pesquisa"
          description={`Quanto tempo cada etapa levou, da abertura até ${pesquisa.status === "concluida" ? "a conclusão" : "hoje"}.`}
        >
          <PesquisaEvolucao pesquisa={pesquisa} />
        </Secao>
      ) : null}
    </div>
  );
}
