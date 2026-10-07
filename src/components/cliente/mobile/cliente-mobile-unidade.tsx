"use client";

import { useEffect, useMemo, useState } from "react";

import { Check, ChevronLeft, ClipboardList, FileDown } from "lucide-react";

import { FaixaPonto, faixaDoGhe, faixaPorId, type Faixa } from "@/src/components/cliente/cliente-faixas";
import { QuandoRespondem } from "@/src/components/cliente/cliente-quando-respondem";
import { BarraAnimada, Contagem } from "@/src/components/cliente/cliente-motion";
import { PesquisaStepper } from "@/src/components/cliente/cliente-pesquisa-geral";
import { PesquisaEvolucao, temEvolucao } from "@/src/components/cliente/cliente-pesquisa-evolucao";
import { QuorumExplicacao } from "@/src/components/cliente/cliente-quorum";
import { ClienteRelatorio } from "@/src/components/cliente/cliente-relatorio";
import {
  SITUACAO_META,
  formatData,
  pesquisasDaUnidade,
  situacaoDaPesquisa,
} from "@/src/components/cliente/cliente-status";
import { ClienteMobileParticipantes } from "@/src/components/cliente/mobile/cliente-mobile-participantes";
import { Chip, ChipRow, SecaoMobile } from "@/src/components/cliente/mobile/mobile-ui";
import {
  percentualGhe,
  reforcoPorSeveridade,
  type ReforcoAgrupado,
} from "@/src/core/services/cliente-narrativa.service";
import { cn } from "@/src/lib/utils";
import type { ClientePesquisa, ClienteUnidade } from "@/src/types/cliente";

// A urgência do reforço é dita pela faixa do quórum em que o grupo está.
const FAIXA_DO_REFORCO: Record<ReforcoAgrupado["severidade"], Faixa> = { critico: "0", prioridade: "40", atencao: "70" };

function Destaque({ pesquisa }: { pesquisa: ClientePesquisa }) {
  const quorum = pesquisa.quorum;
  if (!quorum) {
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-border bg-card p-5 text-sm text-muted-foreground">
        <ClipboardList className="h-5 w-5 shrink-0 text-primary" />
        A participação aparece aqui assim que as primeiras respostas chegarem.
      </div>
    );
  }
  const taxa = quorum.totalColaboradores > 0 ? Math.round((quorum.totalRespostas / quorum.totalColaboradores) * 100) : 0;
  const ghesOk = quorum.ghes.filter((ghe) => ghe.atingido).length;
  const indicadores = [
    { label: "Respostas", valor: `${quorum.totalRespostas}/${quorum.totalColaboradores}` },
    { label: "Taxa", valor: `${taxa}%` },
    { label: "GHEs ok", valor: `${ghesOk}/${quorum.ghes.length}` },
  ];
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <p className="text-sm text-muted-foreground">Quórum de participação</p>
      <p className={cn("mt-1 text-5xl font-bold leading-none tracking-tight", quorum.atingido && "text-primary")}>
        <Contagem valor={quorum.percentual} sufixo="%" />
      </p>
      <BarraAnimada
        className="mt-4 h-2"
        value={quorum.percentual}
        indicatorClassName={quorum.atingido || !pesquisa.coletaAberta ? "bg-primary" : "bg-[#3E98AD]"}
      />
      <dl className="mt-4 grid grid-cols-3 divide-x divide-border rounded-xl bg-muted/50 py-3">
        {indicadores.map((item) => (
          <div key={item.label} className="px-3 text-center">
            <dd className="text-base font-semibold tabular-nums">{item.valor}</dd>
            <dt className="mt-0.5 text-[0.6875rem] text-muted-foreground">{item.label}</dt>
          </div>
        ))}
      </dl>
      <div className="mt-4">
        <QuorumExplicacao quorum={quorum} coletaAberta={pesquisa.coletaAberta} />
      </div>
    </div>
  );
}

function Grupos({ pesquisa }: { pesquisa: ClientePesquisa }) {
  const quorum = pesquisa.quorum;
  const [todos, setTodos] = useState(false);
  if (!quorum || quorum.ghes.length === 0) return null;
  const ordenados = pesquisa.coletaAberta
    ? [...quorum.ghes].sort((a, b) => Number(a.atingido) - Number(b.atingido) || percentualGhe(a) - percentualGhe(b))
    : quorum.ghes;
  const LIMITE = 5;
  const visiveis = todos ? ordenados : ordenados.slice(0, LIMITE);

  return (
    <SecaoMobile
      titulo="Participação por GHE"
      descricao={pesquisa.coletaAberta ? "Quem mais precisa de respostas aparece primeiro." : "Como cada grupo terminou a coleta."}
    >
      <ul className="divide-y divide-border/70 rounded-2xl border border-border bg-card">
        {visiveis.map((ghe, index) => {
          const faixa = faixaPorId(pesquisa.coletaAberta ? faixaDoGhe(ghe) : "atingiu");
          const faltam = Math.max(0, ghe.meta - ghe.respostas);
          return (
            <li key={ghe.nome} className="px-4 py-3">
              <div className="flex items-baseline justify-between gap-3">
                <p className="min-w-0 truncate text-sm font-medium">{ghe.nome}</p>
                <p className="shrink-0 text-xs tabular-nums">
                  {ghe.atingido ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-primary">
                      <Check className="h-3 w-3" strokeWidth={3} /> Completo
                    </span>
                  ) : pesquisa.coletaAberta ? (
                    <span className={cn("font-semibold", faixa.texto)}>
                      Faltam {faltam}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">
                      {ghe.respostas} de {ghe.meta}
                    </span>
                  )}
                </p>
              </div>
              <BarraAnimada
                className="mt-2 h-1.5"
                value={percentualGhe(ghe)}
                atraso={200 + index * 60}
                indicatorClassName={faixa.barra}
              />
            </li>
          );
        })}
        {ordenados.length > LIMITE ? (
          <li>
            <button type="button" onClick={() => setTodos((atual) => !atual)} className="h-11 w-full text-sm font-semibold text-primary">
              {todos ? "Mostrar menos" : `Ver todos os ${ordenados.length} grupos`}
            </button>
          </li>
        ) : null}
      </ul>
    </SecaoMobile>
  );
}

function OndeReforcar({ pesquisa }: { pesquisa: ClientePesquisa }) {
  const grupos = reforcoPorSeveridade(pesquisa);
  if (grupos.length === 0) return null;
  return (
    <SecaoMobile titulo="Onde reforçar a comunicação" descricao="Mobilização dos grupos, não cobrança individual.">
      <ul className="space-y-2.5">
        {grupos.map((grupo) => (
          <li key={grupo.severidade} className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold">
                <FaixaPonto cor={faixaPorId(FAIXA_DO_REFORCO[grupo.severidade]).cor} />
                {faixaPorId(FAIXA_DO_REFORCO[grupo.severidade]).label}
              </span>
              <span className="text-xs text-muted-foreground">
                Faltam {grupo.faltam} {grupo.faltam === 1 ? "resposta" : "respostas"}
              </span>
            </div>
            <p className="mt-2 text-sm font-semibold">{grupo.ghes.map((ghe) => ghe.nome).join(", ")}</p>
            <p className="mt-1.5 text-sm text-muted-foreground">{grupo.acao}</p>
            <p className="mt-2 border-l-2 border-primary/40 pl-2.5 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">Mensagem-chave:</span> {grupo.mensagem}
            </p>
          </li>
        ))}
      </ul>
    </SecaoMobile>
  );
}

function VisaoGeral({ pesquisa }: { pesquisa: ClientePesquisa }) {
  return (
    <div className="space-y-7">
      <Destaque pesquisa={pesquisa} />
      <SecaoMobile titulo="Etapas da pesquisa">
        <div className="rounded-2xl border border-border bg-card p-4">
          <PesquisaStepper etapas={pesquisa.etapas} />
        </div>
      </SecaoMobile>
      <Grupos pesquisa={pesquisa} />
      <OndeReforcar pesquisa={pesquisa} />
      <QuandoRespondem totalRespostas={pesquisa.quorum?.totalRespostas ?? null} />
      {temEvolucao(pesquisa) ? (
        <SecaoMobile titulo="Evolução" descricao="Quanto tempo cada etapa levou.">
          <div className="rounded-2xl border border-border bg-card p-4">
            <PesquisaEvolucao pesquisa={pesquisa} />
          </div>
        </SecaoMobile>
      ) : null}
    </div>
  );
}

// A unidade no celular é uma tela própria, não um modal: barra de topo com voltar,
// abas fixas e conteúdo pensado para rolar com o polegar.
export function ClienteMobileUnidade({
  unidade,
  grupo,
  onClose,
}: {
  unidade: ClienteUnidade | null;
  grupo: string;
  onClose: () => void;
}) {
  const pesquisas = useMemo(() => (unidade ? pesquisasDaUnidade(unidade) : []), [unidade]);
  const [selecionada, setSelecionada] = useState(0);
  const [aba, setAba] = useState<"geral" | "participantes">("geral");
  const [relatorio, setRelatorio] = useState(false);

  useEffect(() => {
    setSelecionada(0);
    setAba("geral");
    setRelatorio(false);
  }, [unidade]);

  useEffect(() => {
    if (!unidade) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
    };
  }, [unidade]);

  if (!unidade) return null;

  const atual = pesquisas[Math.min(selecionada, pesquisas.length - 1)] ?? null;
  const situacao = situacaoDaPesquisa(atual?.pesquisa);
  const abaAtiva = atual ? aba : "geral";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Pesquisa de ${unidade.nome}`}
      className="fixed inset-0 z-40 animate-dialog-in overflow-y-auto overscroll-contain bg-background motion-reduce:animate-none"
    >
      <header className="sticky top-0 z-20 border-b border-border bg-card/95 backdrop-blur">
        <div className="flex h-14 items-center gap-1 px-1.5">
          <button
            type="button"
            onClick={onClose}
            aria-label="Voltar"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-foreground active:bg-muted"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[0.9375rem] font-semibold leading-tight">{unidade.nome}</p>
            <p className="truncate text-xs text-muted-foreground">
              {SITUACAO_META[situacao].label}
              {atual?.pesquisa.inicioColeta ? ` · desde ${formatData(atual.pesquisa.inicioColeta)}` : ""}
            </p>
          </div>
          {atual ? (
            <button
              type="button"
              onClick={() => setRelatorio(true)}
              aria-label="Exportar informativo"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-primary active:bg-muted"
            >
              <FileDown className="h-5 w-5" />
            </button>
          ) : null}
        </div>
        {atual ? (
          <div role="tablist" aria-label="Conteúdo" className="grid grid-cols-2">
            {(
              [
                { id: "geral", label: "Visão geral" },
                { id: "participantes", label: "Participantes" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={abaAtiva === item.id}
                onClick={() => setAba(item.id)}
                className={cn(
                  "h-11 border-b-2 text-sm font-semibold transition-colors",
                  abaAtiva === item.id ? "border-primary text-primary" : "border-transparent text-muted-foreground",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        ) : null}
      </header>

      <div className="px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-4">
        {pesquisas.length > 1 ? (
          <ChipRow className="mb-4">
            {pesquisas.map((item, index) => (
              <Chip key={item.servico.tipo} ativo={index === selecionada} onClick={() => setSelecionada(index)}>
                Pesquisa {item.servico.sigla}
              </Chip>
            ))}
          </ChipRow>
        ) : null}

        <div key={`${abaAtiva}-${selecionada}`} className="animate-fade-in-up motion-reduce:animate-none">
          {!atual ? (
            <div className="rounded-2xl border border-dashed border-border px-6 py-10 text-center">
              <ClipboardList className="mx-auto h-6 w-6 text-primary" />
              <p className="mt-3 text-sm font-semibold">A pesquisa ainda não foi aberta</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Assim que os convites forem enviados, a participação dos colaboradores aparece aqui.
              </p>
            </div>
          ) : abaAtiva === "participantes" ? (
            <ClienteMobileParticipantes pesquisaId={atual.pesquisa.id} coletaAberta={atual.pesquisa.coletaAberta} />
          ) : (
            <VisaoGeral pesquisa={atual.pesquisa} />
          )}
        </div>

        <p className="mt-8 px-1 text-center text-xs text-muted-foreground">
          Dúvidas sobre a pesquisa? Fale com o seu gestor de conta BR MED.
        </p>
      </div>

      {relatorio && atual ? (
        <ClienteRelatorio
          pesquisa={atual.pesquisa}
          unidade={unidade.nome}
          grupo={grupo}
          sigla={atual.servico.sigla}
          onClose={() => setRelatorio(false)}
        />
      ) : null}
    </div>
  );
}
