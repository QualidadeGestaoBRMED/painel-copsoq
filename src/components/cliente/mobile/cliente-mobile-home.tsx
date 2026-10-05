"use client";

import { Search, X } from "lucide-react";

import { LogoutButton } from "@/src/components/auth/logout-button";
import { BarraAnimada, Contagem } from "@/src/components/cliente/cliente-motion";
import { plural, pesquisasDaUnidade, respostasFaltando } from "@/src/components/cliente/cliente-status";
import { AnelMini, Chip, ChipRow } from "@/src/components/cliente/mobile/mobile-ui";
import { cn } from "@/src/lib/utils";
import type { ClienteUnidade } from "@/src/types/cliente";

export type ResumoGrupo = {
  respostas: number;
  convidados: number;
  comMinimo: number;
  comQuorum: number;
  concluidas: number;
  total: number;
};

type Opcao = { id: string; label: string; contagem: number };
type OpcaoFaixa = Opcao & { cor: string };

function legendaDaUnidade(unidade: ClienteUnidade) {
  const pesquisa = pesquisasDaUnidade(unidade)[0]?.pesquisa ?? null;
  if (!pesquisa) return { pesquisa, texto: "Pesquisa ainda não aberta" };
  const quorum = pesquisa.quorum;
  if (!quorum) return { pesquisa, texto: pesquisa.coletaAberta ? "Aguardando as primeiras respostas" : "Sem dados de participação" };
  if (quorum.atingido) return { pesquisa, texto: "Participação mínima atingida" };
  const faltam = respostasFaltando(pesquisa);
  // Coleta encerrada: o que interessa é como terminou, não repetir "encerrada" em todo cartão.
  return {
    pesquisa,
    texto:
      faltam !== null
        ? `Faltam ${plural(faltam, "resposta", "respostas")}`
        : `${quorum.totalRespostas} de ${quorum.totalColaboradores} responderam`,
  };
}

function UnidadeCard({ unidade, onOpen }: { unidade: ClienteUnidade; onOpen: (unidade: ClienteUnidade) => void }) {
  const { pesquisa, texto } = legendaDaUnidade(unidade);
  const quorum = pesquisa?.quorum ?? null;
  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(unidade)}
        className="flex w-full items-center gap-3.5 rounded-2xl border border-border bg-card p-4 text-left shadow-[0_1px_2px_rgba(25,59,79,0.04)] transition-transform active:scale-[0.99]"
      >
        <div className="min-w-0 flex-1">
          <p className="truncate text-[0.9375rem] font-semibold leading-snug">{unidade.nome}</p>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {pesquisa ? pesquisa.faseLabel : unidade.servicoContratado}
          </p>
          <p
            className={cn(
              "mt-2 text-xs font-medium",
              quorum?.atingido ? "text-primary" : pesquisa?.coletaAberta && quorum ? "text-aviso" : "text-muted-foreground",
            )}
          >
            {texto}
          </p>
        </div>
        {quorum ? <AnelMini percentual={quorum.percentual} atingido={quorum.atingido} tamanho={52} /> : null}
      </button>
    </li>
  );
}

export function ClienteMobileHome({
  previewBar,
  grupo,
  loading,
  erro,
  resumo,
  abas,
  aba,
  onAba,
  faixas,
  faixa,
  onFaixa,
  busca,
  onBusca,
  unidades,
  onOpen,
}: {
  previewBar: React.ReactNode;
  grupo: string | null;
  loading: boolean;
  erro: string | null;
  resumo: ResumoGrupo;
  abas: Opcao[];
  aba: string;
  onAba: (id: string) => void;
  faixas: OpcaoFaixa[];
  faixa: string | null;
  onFaixa: (id: string | null) => void;
  busca: string;
  onBusca: (valor: string) => void;
  unidades: ClienteUnidade[];
  onOpen: (unidade: ClienteUnidade) => void;
}) {
  const taxa = resumo.convidados > 0 ? Math.round((resumo.respostas / resumo.convidados) * 100) : 0;

  return (
    <main className="min-h-screen bg-background pb-[max(2rem,env(safe-area-inset-bottom))]">
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border/70 bg-background/90 px-4 backdrop-blur">
        <img src="/marca-principal-cor-small.png" alt="BR MED Saúde Corporativa" width={220} height={50} className="h-7 w-auto" />
        <LogoutButton />
      </header>

      <div className="px-4">
        <div className="pt-3">{previewBar}</div>

        <section className="pt-5">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">Pesquisa NR-01 · Riscos psicossociais</p>
          <h1 className="mt-1 text-2xl font-semibold leading-tight tracking-tight">{grupo ?? " "}</h1>
        </section>

        {/* Um número só em destaque; o resto é contexto em duas linhas. */}
        <section className="mt-4 overflow-hidden rounded-2xl bg-[#193B4F] p-5 text-white">
          <p className="text-sm text-white/70">Colaboradores que já responderam</p>
          {loading ? (
            <div className="mt-2 h-12 w-32 animate-pulse rounded-lg bg-white/10" />
          ) : (
            <p className="mt-1 flex items-end gap-2">
              <span className="text-5xl font-bold leading-none tracking-tight">
                <Contagem valor={taxa} sufixo="%" />
              </span>
              <span className="pb-1 text-sm text-white/70">
                {resumo.respostas.toLocaleString("pt-BR")} de {resumo.convidados.toLocaleString("pt-BR")}
              </span>
            </p>
          )}
          <BarraAnimada className="mt-4 h-2 bg-white/15" value={loading ? 0 : taxa} indicatorClassName="bg-white" />
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <div className="rounded-xl bg-white/10 px-3.5 py-3">
              <p className="text-xl font-semibold leading-none">
                {loading ? "–" : resumo.comMinimo}
                <span className="text-sm font-normal text-white/60"> / {loading ? "–" : resumo.comQuorum}</span>
              </p>
              <p className="mt-1.5 text-xs leading-snug text-white/70">unidades no mínimo de respostas</p>
            </div>
            <div className="rounded-xl bg-white/10 px-3.5 py-3">
              <p className="text-xl font-semibold leading-none">
                {loading ? "–" : resumo.concluidas}
                <span className="text-sm font-normal text-white/60"> / {loading ? "–" : resumo.total}</span>
              </p>
              <p className="mt-1.5 text-xs leading-snug text-white/70">pesquisas concluídas</p>
            </div>
          </div>
        </section>
      </div>

      {/* Filtros fixos no topo enquanto a lista rola. */}
      <div className="sticky top-14 z-20 mt-5 space-y-2.5 bg-background/95 px-4 pb-3 pt-2 backdrop-blur">
        <label className="relative block">
          <span className="sr-only">Buscar unidade</span>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={busca}
            onChange={(event) => onBusca(event.target.value)}
            placeholder="Buscar unidade"
            className="h-11 w-full rounded-full border border-input bg-card pl-10 pr-10 text-[0.9375rem] placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          {busca ? (
            <button
              type="button"
              onClick={() => onBusca("")}
              aria-label="Limpar busca"
              className="absolute right-1.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </label>
        <ChipRow>
          {abas.map((item) => (
            <Chip key={item.id} ativo={aba === item.id} onClick={() => onAba(item.id)} contagem={loading ? undefined : item.contagem}>
              {item.label}
            </Chip>
          ))}
        </ChipRow>
        <ChipRow>
          {faixas.map((item) => (
            <Chip
              key={item.id}
              ativo={faixa === item.id}
              onClick={() => onFaixa(faixa === item.id ? null : item.id)}
              cor={item.cor}
              contagem={loading ? undefined : item.contagem}
            >
              {item.label}
            </Chip>
          ))}
        </ChipRow>
      </div>

      <div className="px-4">
        {erro ? (
          <p className="rounded-2xl border border-border bg-card px-5 py-8 text-center text-sm text-muted-foreground">{erro}</p>
        ) : loading ? (
          <ul className="space-y-2.5">
            {Array.from({ length: 5 }).map((_, index) => (
              <li key={index} className="h-[5.75rem] animate-pulse rounded-2xl border border-border bg-card" />
            ))}
          </ul>
        ) : unidades.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border px-5 py-10 text-center text-sm text-muted-foreground">
            Nenhuma unidade neste filtro.
          </p>
        ) : (
          <>
            <p className="mb-2 px-1 text-xs text-muted-foreground">{plural(unidades.length, "unidade", "unidades")}</p>
            <ul className="space-y-2.5">
              {unidades.map((unidade) => (
                <UnidadeCard key={unidade.id} unidade={unidade} onOpen={onOpen} />
              ))}
            </ul>
          </>
        )}
      </div>
    </main>
  );
}
