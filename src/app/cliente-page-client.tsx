"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";

import { useRouter } from "next/navigation";

import { Columns3, Eye, List, Search, X } from "lucide-react";

import { LogoutButton } from "@/src/components/auth/logout-button";
import { BarraEmpilhada, ORDINAL_TEAL, Rosca, Zonas } from "@/src/components/cliente/cliente-graficos";
import { Contagem } from "@/src/components/cliente/cliente-motion";
import { SITUACAO_META, pesquisasDaUnidade, situacaoDaPesquisa, type PesquisaSituacao } from "@/src/components/cliente/cliente-status";
import { ClienteUnidadeDetalhe } from "@/src/components/cliente/cliente-unidade-detalhe";
import { ClienteMobileHome, type ResumoGrupo } from "@/src/components/cliente/mobile/cliente-mobile-home";
import { ClienteMobileUnidade } from "@/src/components/cliente/mobile/cliente-mobile-unidade";
import { useIsMobile } from "@/src/components/cliente/use-mobile";
import { ClienteKanban } from "@/src/components/cliente/cliente-kanban";
import { ClienteUnidadesTable } from "@/src/components/cliente/cliente-unidades-table";
import { Card, CardContent } from "@/src/components/ui/card";
import { normalizeText } from "@/src/core/utils/normalize";
import { cn } from "@/src/lib/utils";
import type { ClientePainel, ClienteUnidade } from "@/src/types/cliente";

type Visao = "lista" | "kanban";
const VISAO_STORAGE_KEY = "cliente-visao";

type Aba = "em_coleta" | "em_analise" | "concluida" | "todas";

// Na ordem da jornada: coleta de respostas, análise dos resultados, concluída.
// Pesquisa não iniciada só aparece em "Todas".
const ABAS: Array<{ id: Aba; label: string; situacoes: PesquisaSituacao[] | null }> = [
  { id: "em_coleta", label: "Em coleta", situacoes: ["precisa_respostas", "minimo_atingido"] },
  { id: "em_analise", label: "Em análise", situacoes: ["em_analise"] },
  { id: "concluida", label: "Concluídas", situacoes: ["concluida"] },
  { id: "todas", label: "Todas", situacoes: null },
];

const numero = new Intl.NumberFormat("pt-BR");

type UnidadeComPesquisa = { unidade: ClienteUnidade; situacao: PesquisaSituacao; percentual: number };

// Faixas do quórum (participação mínima) (escala do relatório semanal). Também viram filtro da lista.
type Faixa = "atingiu" | "70" | "40" | "0";

const FAIXAS: Array<{ id: Faixa; label: string; cor: string }> = [
  { id: "atingiu", label: "100%", cor: "#00667C" },
  { id: "70", label: "70%\u00a0a\u00a099%", cor: "#3E98AD" },
  { id: "40", label: "40%\u00a0a\u00a069%", cor: "#8FB1BB" },
  { id: "0", label: "Até\u00a039%", cor: "bg-border" },
];

function faixaDe(unidade: ClienteUnidade): Faixa | null {
  const quorum = pesquisasDaUnidade(unidade)[0]?.pesquisa.quorum;
  if (!quorum) return null;
  if (quorum.atingido) return "atingiu";
  if (quorum.percentual >= 70) return "70";
  if (quorum.percentual >= 40) return "40";
  return "0";
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store" });
  const payload = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(payload.error ?? `Falha ao carregar (${response.status}).`);
  return payload;
}

// Pré-visualização interna: enquanto não existe login de cliente, quem é da BR
// MED escolhe o grupo aqui. Sai quando o grupo passar a vir da sessão.
function PreviewBar({ grupos, grupo, onChange }: { grupos: string[]; grupo: string | null; onChange: (grupo: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border border-dashed border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
      <Eye className="h-3.5 w-3.5 shrink-0" />
      <span className="font-semibold">Pré-visualização interna</span>
      <span className="hidden text-amber-800/80 sm:inline">o cliente verá apenas o próprio grupo.</span>
      <label className="flex w-full min-w-0 items-center gap-2 sm:ml-auto sm:w-auto">
        <span className="shrink-0 text-amber-800/80">Ver como</span>
        <select
          value={grupo ?? ""}
          onChange={(event) => onChange(event.target.value)}
          className="h-8 w-full min-w-0 rounded-md border border-amber-300 bg-white px-2 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 sm:h-7 sm:w-auto sm:max-w-[18rem]"
        >
          {grupo ? null : <option value="">Selecione um grupo</option>}
          {grupos.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

function ClienteHeader({ grupo }: { grupo: string | null }) {
  return (
    <header className="rounded-lg border border-border bg-card p-4 shadow-sm sm:p-6">
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:gap-10">
          <img
            src="/marca-principal-cor-small.png"
            alt="BR MED Saúde Corporativa"
            width={220}
            height={50}
            className="h-8 w-auto self-start sm:h-11"
          />
          <div className="min-w-0 sm:pl-2">
            <p className="text-base font-semibold text-foreground sm:text-xl">Pesquisa NR-01 · Riscos Psicossociais</p>
            <p className="mt-0.5 truncate text-sm text-muted-foreground">{grupo ?? " "}</p>
          </div>
        </div>
        <LogoutButton />
      </div>
    </header>
  );
}

// Uma fotografia da pesquisa no grupo: quantos responderam e em que pé estão as unidades.
// Os indicadores do topo, cada um com o gráfico que mostra o que o número sozinho
// esconde: quanto falta (barra), em que fase estão as unidades (parte do todo) e
// como a participação se espalha entre elas (régua de pontos).
function ResumoPesquisa({
  itens,
  loading,
  onFiltrar,
  onFiltrarFaixa,
  faixaAtiva,
  abaAtiva,
}: {
  itens: UnidadeComPesquisa[];
  loading: boolean;
  onFiltrar: (aba: Aba) => void;
  onFiltrarFaixa: (faixa: Faixa) => void;
  faixaAtiva: Faixa | null;
  abaAtiva: Aba;
}) {
  const carrosselRef = useRef<HTMLDivElement>(null);
  const [pagina, setPagina] = useState(0);
  const atualizarPagina = () => {
    const el = carrosselRef.current;
    const primeiro = el?.firstElementChild as HTMLElement | null;
    if (!el || !primeiro) return;
    setPagina(Math.min(2, Math.round(el.scrollLeft / primeiro.offsetWidth)));
  };
  const comQuorum = itens
    .map(({ unidade }) => ({ unidade, quorum: pesquisasDaUnidade(unidade)[0]?.pesquisa.quorum ?? null }))
    .filter((item): item is { unidade: ClienteUnidade; quorum: NonNullable<typeof item.quorum> } => Boolean(item.quorum));
  const respostas = comQuorum.reduce((acc, { quorum }) => acc + quorum.totalRespostas, 0);
  const convidados = comQuorum.reduce((acc, { quorum }) => acc + quorum.totalColaboradores, 0);
  const taxa = convidados > 0 ? Math.round((respostas / convidados) * 100) : 0;
  const comMinimo = comQuorum.filter(({ quorum }) => quorum.atingido).length;
  const conta = (...situacoes: PesquisaSituacao[]) => itens.filter((item) => situacoes.includes(item.situacao)).length;

  const segmentos = [
    { id: "concluida", label: "Concluídas", valor: conta("concluida"), cor: ORDINAL_TEAL[2] },
    { id: "em_analise", label: "Em análise", valor: conta("em_analise"), cor: ORDINAL_TEAL[1] },
    { id: "coleta", label: "Em coleta", valor: conta("precisa_respostas", "minimo_atingido"), cor: ORDINAL_TEAL[0] },
    { id: "nao_iniciada", label: "Não iniciadas", valor: conta("nao_iniciada"), cor: "bg-border" },
  ];
  const abaDoSegmento: Record<string, Aba> = {
    concluida: "concluida",
    em_analise: "em_analise",
    coleta: "em_coleta",
    nao_iniciada: "todas",
  };

  const faixas = FAIXAS.map((faixa) => ({
    ...faixa,
    valor: comQuorum.filter(({ unidade }) => faixaDe(unidade) === faixa.id).length,
  }));

  const Rotulo = ({ children }: { children: React.ReactNode }) => (
    <p className="text-[0.6875rem] font-semibold uppercase tracking-wide text-muted-foreground">{children}</p>
  );
  const Esqueleto = () => (
    <div className="mt-3 space-y-3">
      <div className="h-8 w-24 animate-pulse rounded bg-muted" />
      <div className="h-2.5 w-full animate-pulse rounded-full bg-muted" />
    </div>
  );

  return (
    <div>
      {/* Três cards de mesma largura e altura. No celular viram carrossel. */}
      <div
        ref={carrosselRef}
        onScroll={atualizarPagina}
        className="-mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain px-1 pb-1 [scrollbar-width:none] lg:mx-0 lg:grid lg:snap-none lg:grid-cols-3 lg:gap-4 lg:overflow-visible lg:px-0 [&::-webkit-scrollbar]:hidden"
      >
        <Card className="w-[86%] shrink-0 snap-start p-5 lg:w-auto lg:shrink lg:p-6">
          <Rotulo>Respostas recebidas</Rotulo>
          {loading ? (
            <Esqueleto />
          ) : (
            <div className="mt-1.5 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-[2.1375rem] font-bold leading-none tracking-tight">
                  <Contagem valor={respostas} />
                  <span className="ml-1.5 text-[1.1875rem] font-medium text-muted-foreground">/ {numero.format(convidados)}</span>
                </p>
                <p className="mt-1.5 text-xs text-muted-foreground">dos convidados já responderam</p>
              </div>
              <Rosca valor={taxa} ariaLabel={`${taxa}% dos convidados já responderam`} />
            </div>
          )}
        </Card>

        <Card className="w-[86%] shrink-0 snap-start p-5 lg:w-auto lg:shrink lg:p-6">
          <Rotulo>Situação das pesquisas</Rotulo>
          {loading ? (
            <Esqueleto />
          ) : (
            <>
              <p className="mt-1.5 text-3xl font-bold leading-none tracking-tight">
                <Contagem valor={itens.length} />
                <span className="ml-1.5 text-base font-medium text-muted-foreground">unidades</span>
              </p>
              <p className="mt-1.5 truncate text-xs text-muted-foreground">Unidades por etapa da pesquisa. Clique para filtrar.</p>
              <div className="mt-4">
                <BarraEmpilhada
                  ariaLabel="Unidades por situação da pesquisa"
                  variante="horizontal"
                  selecionados={faixaAtiva ? [] : Object.keys(abaDoSegmento).filter((id) => abaDoSegmento[id] === abaAtiva && abaAtiva !== "todas")}
                  segmentos={segmentos}
                  onSelect={(id) => onFiltrar(abaDoSegmento[id] ?? "todas")}
                />
              </div>
            </>
          )}
        </Card>

        <Card className="w-[86%] shrink-0 snap-start p-5 lg:w-auto lg:shrink lg:p-6">
          <Rotulo>Quórum de participação</Rotulo>
          {loading ? (
            <Esqueleto />
          ) : (
            <>
              <p className="mt-1.5 text-3xl font-bold leading-none tracking-tight">
                <Contagem valor={comMinimo} />
                <span className="ml-1.5 text-base font-medium text-muted-foreground">
                  de {comQuorum.length} {comQuorum.length === 1 ? "atingiu" : "atingiram"} o quórum
                </span>
              </p>
              <p className="mt-1.5 truncate text-xs text-muted-foreground">Unidades por faixa de participação. Clique para filtrar.</p>
              <div className="mt-4">
                <Zonas
                  ariaLabel="Unidades por faixa de participação no quórum"
                  // Da zona mais distante do mínimo à que já atingiu 100%, na ordem de leitura.
                  zonas={[...faixas].reverse()}
                  selecionada={faixaAtiva}
                  onSelect={(id) => onFiltrarFaixa(id as Faixa)}
                />
              </div>
            </>
          )}
        </Card>
      </div>
      {/* Celular: os três indicadores viram carrossel; os pontos dizem qual está à vista. */}
      <div className="flex justify-center gap-1.5 pt-3 lg:hidden" aria-hidden="true">
        {[0, 1, 2].map((index) => (
          <span
            key={index}
            className={cn("h-1.5 rounded-full transition-all", pagina === index ? "w-4 bg-primary" : "w-1.5 bg-border")}
          />
        ))}
      </div>
    </div>
  );
}

function resumoDoGrupo(itens: UnidadeComPesquisa[]): ResumoGrupo {
  const quoruns = itens
    .map(({ unidade }) => pesquisasDaUnidade(unidade)[0]?.pesquisa.quorum ?? null)
    .filter((quorum): quorum is NonNullable<typeof quorum> => Boolean(quorum));
  return {
    respostas: quoruns.reduce((acc, quorum) => acc + quorum.totalRespostas, 0),
    convidados: quoruns.reduce((acc, quorum) => acc + quorum.totalColaboradores, 0),
    comMinimo: quoruns.filter((quorum) => quorum.atingido).length,
    comQuorum: quoruns.length,
    concluidas: itens.filter((item) => item.situacao === "concluida").length,
    total: itens.length,
  };
}

function ListSkeleton() {
  return (
    <Card className="overflow-hidden">
      <div className="h-11 border-b border-border bg-muted/50" />
      {Array.from({ length: 6 }).map((_, index) => (
        <div key={index} className="flex items-center gap-6 border-b border-border/70 px-5 py-4">
          <div className="w-1/4 space-y-2">
            <div className="h-4 w-3/4 animate-pulse rounded bg-muted" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-muted" />
          </div>
          <div className="h-4 w-1/6 animate-pulse rounded bg-muted" />
          <div className="h-2 flex-1 animate-pulse rounded-full bg-muted" />
          <div className="h-4 w-14 animate-pulse rounded bg-muted" />
        </div>
      ))}
    </Card>
  );
}

// Troca de conteúdo sem corte: o antigo some em fade e o novo entra em fade. Enquanto a
// `chave` não muda (ex.: digitar na busca) o conteúdo atualiza na hora, sem animar.
function Transicao({ chave, children }: { chave: string; children: React.ReactNode }) {
  const [atual, setAtual] = useState(chave);
  const [saindo, setSaindo] = useState(false);
  const retido = useRef(children);
  if (chave === atual) retido.current = children;

  useEffect(() => {
    if (chave === atual) return;
    setSaindo(true);
    const timer = setTimeout(() => {
      setAtual(chave);
      setSaindo(false);
    }, 150);
    return () => clearTimeout(timer);
  }, [chave, atual]);

  return (
    <div className={cn("transition-opacity ease-out motion-reduce:transition-none", saindo ? "opacity-0 duration-150" : "opacity-100 duration-300")}>
      {retido.current}
    </div>
  );
}

export default function ClientePageClient({ initialGrupo }: { initialGrupo?: string }) {
  const router = useRouter();
  const [grupos, setGrupos] = useState<string[]>([]);
  const [grupo, setGrupo] = useState<string | null>(initialGrupo ?? null);
  const [painel, setPainel] = useState<ClientePainel | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aba, setAba] = useState<Aba>("em_coleta");
  const [faixa, setFaixa] = useState<Faixa | null>(null);
  const [busca, setBusca] = useState("");
  const [aberta, setAberta] = useState<ClienteUnidade | null>(null);
  const buscaAplicada = useDeferredValue(busca);
  const [visao, setVisao] = useState<Visao>("lista");

  // A escolha da visão é do usuário e vale nas próximas visitas.
  useEffect(() => {
    try {
      const salva = window.localStorage.getItem(VISAO_STORAGE_KEY);
      if (salva === "lista" || salva === "kanban") setVisao(salva);
    } catch {
      // sem storage: fica na lista
    }
  }, []);

  const trocarVisao = (proxima: Visao) => {
    setVisao(proxima);
    // O kanban já separa por etapa: abre com todas as colunas, não só a da aba em uso.
    if (proxima === "kanban") setAba("todas");
    try {
      window.localStorage.setItem(VISAO_STORAGE_KEY, proxima);
    } catch {
      // sem storage: vale só nesta visita
    }
  };

  useEffect(() => {
    fetchJson<{ grupos: string[] }>("/api/cliente/painel")
      .then(({ grupos: lista }) => {
        setGrupos(lista);
        setGrupo((atual) => (atual && lista.includes(atual) ? atual : (lista[0] ?? null)));
        if (lista.length === 0) setLoading(false);
      })
      .catch((err: Error) => {
        setError(err.message);
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    if (!grupo) return;
    let cancelado = false;
    setLoading(true);
    setError(null);
    fetchJson<{ painel: ClientePainel }>(`/api/cliente/painel?grupo=${encodeURIComponent(grupo)}`)
      .then(({ painel: proximo }) => {
        if (!cancelado) setPainel(proximo);
      })
      .catch((err: Error) => {
        if (!cancelado) setError(err.message);
      })
      .finally(() => {
        if (!cancelado) setLoading(false);
      });
    return () => {
      cancelado = true;
    };
  }, [grupo]);

  const trocarGrupo = useCallback(
    (proximo: string) => {
      setGrupo(proximo);
      setAba("em_coleta");
      setFaixa(null);
      setBusca("");
      setAberta(null);
      router.replace(`/cliente?grupo=${encodeURIComponent(proximo)}`, { scroll: false });
    },
    [router],
  );

  // Quem precisa de respostas vem primeiro, e dentro disso quem está mais longe do mínimo.
  const itens = useMemo<UnidadeComPesquisa[]>(() => {
    const collator = new Intl.Collator("pt-BR", { numeric: true, sensitivity: "base" });
    return (painel?.unidades ?? [])
      .map((unidade) => {
        const pesquisa = pesquisasDaUnidade(unidade)[0]?.pesquisa ?? null;
        return { unidade, situacao: situacaoDaPesquisa(pesquisa), percentual: pesquisa?.quorum?.percentual ?? 0 };
      })
      .sort(
        (a, b) =>
          SITUACAO_META[a.situacao].ordem - SITUACAO_META[b.situacao].ordem ||
          a.percentual - b.percentual ||
          collator.compare(a.unidade.nome, b.unidade.nome),
      );
  }, [painel]);

  const contagem = useMemo(
    () =>
      Object.fromEntries(
        ABAS.map((item) => [item.id, item.situacoes ? itens.filter((i) => item.situacoes?.includes(i.situacao)).length : itens.length]),
      ) as Record<Aba, number>,
    [itens],
  );

  // Grupo sem pesquisa em análise abre direto na próxima aba que tem algo, em vez de numa lista vazia.
  useEffect(() => {
    if (!painel) return;
    setAba((atual) => (contagem[atual] > 0 ? atual : (ABAS.find((item) => contagem[item.id] > 0)?.id ?? "todas")));
  }, [painel, contagem]);

  const visiveis = useMemo(() => {
    const situacoes = ABAS.find((item) => item.id === aba)?.situacoes ?? null;
    const termo = normalizeText(buscaAplicada);
    return itens
      .filter(
        (item) =>
          (!situacoes || situacoes.includes(item.situacao)) &&
          (!faixa || faixaDe(item.unidade) === faixa) &&
          (!termo || normalizeText(item.unidade.nome).includes(termo)),
      )
      .map((item) => item.unidade);
  }, [itens, aba, faixa, buscaAplicada]);

  const faixaAtual = faixa ? (FAIXAS.find((item) => item.id === faixa) ?? null) : null;
  const fecharDetalhe = useCallback(() => setAberta(null), []);
  const isMobile = useIsMobile();

  // Celular: desenho próprio (não o desktop espremido). Mesmos dados e filtros.
  if (isMobile) {
    const resumo = resumoDoGrupo(itens);
    const situacaoDaAba = (id: Aba) => (ABAS.find((item) => item.id === id)?.situacoes ?? null);
    return (
      <>
        <ClienteMobileHome
          previewBar={<PreviewBar grupos={grupos} grupo={grupo} onChange={trocarGrupo} />}
          grupo={painel?.grupo ?? grupo}
          loading={loading}
          erro={error}
          resumo={resumo}
          abas={ABAS.map((item) => ({ id: item.id, label: item.label, contagem: contagem[item.id] }))}
          aba={aba}
          onAba={(id) => setAba(id as Aba)}
          faixas={FAIXAS.map((item) => ({
            ...item,
            // Contagem da faixa dentro da aba em uso, para o número bater com a lista.
            contagem: itens.filter((i) => {
              const situacoes = situacaoDaAba(aba);
              return (!situacoes || situacoes.includes(i.situacao)) && faixaDe(i.unidade) === item.id;
            }).length,
          }))}
          faixa={faixa}
          onFaixa={(id) => setFaixa(id as Faixa | null)}
          busca={busca}
          onBusca={setBusca}
          unidades={visiveis}
          onOpen={setAberta}
        />
        <ClienteMobileUnidade unidade={aberta} grupo={painel?.grupo ?? ""} onClose={fecharDetalhe} />
      </>
    );
  }

  return (
    <main className="min-h-screen bg-background">
      <div className="container py-6 sm:py-8">
        <div className="mx-auto flex w-full max-w-[87.5rem] flex-col gap-4">
          <PreviewBar grupos={grupos} grupo={grupo} onChange={trocarGrupo} />

          <ClienteHeader grupo={painel?.grupo ?? grupo} />

          <ResumoPesquisa
            itens={itens}
            loading={loading}
            onFiltrar={(proxima) => {
              setAba(proxima);
              setFaixa(null);
            }}
            faixaAtiva={faixa}
            abaAtiva={aba}
            onFiltrarFaixa={(proxima) => {
              // A faixa vale para qualquer situação: a lista abre em "Todas" com o recorte.
              setAba("todas");
              setFaixa(proxima);
            }}
          />

          <div className="mt-2 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div
              className="grid grid-cols-4 gap-1 rounded-lg border border-border bg-card p-1 md:-mx-1 md:flex md:overflow-x-auto md:rounded-none md:border-0 md:bg-transparent md:px-1 md:pb-1 md:pt-0"
              role="tablist"
              aria-label="Situação da pesquisa"
            >
              {ABAS.map((item) => {
                const ativa = aba === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={ativa}
                    onClick={() => setAba(item.id)}
                    className={cn(
                      "inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-1.5 py-1.5 text-[0.8125rem] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:justify-start md:gap-2 md:px-3 md:text-sm",
                      ativa ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-card hover:text-foreground",
                    )}
                  >
                    {item.label}
                    <span className={cn("rounded px-1.5 text-xs tabular-nums", ativa ? "bg-primary-foreground/20" : "bg-muted")}>
                      {loading ? "–" : contagem[item.id]}
                    </span>
                  </button>
                );
              })}
              {faixaAtual ? (
                <div className="col-span-4 mt-1 inline-flex animate-fade-in items-center justify-between gap-2 rounded-full border border-border bg-card py-1 pl-3 pr-1 text-sm shadow-sm md:col-span-1 md:ml-2 md:mt-0 md:shrink-0 md:justify-start">
                  <span className="inline-flex min-w-0 items-center gap-2">
                    <span className="text-muted-foreground">Quórum</span>
                    <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                      <span
                        className={cn("h-2 w-2 shrink-0 rounded-full", !faixaAtual.cor.startsWith("#") && faixaAtual.cor)}
                        style={faixaAtual.cor.startsWith("#") ? { backgroundColor: faixaAtual.cor } : undefined}
                      />
                      {faixaAtual.label}
                    </span>
                    <span className="truncate text-muted-foreground">
                      · {visiveis.length} {visiveis.length === 1 ? "unidade" : "unidades"}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setFaixa(null)}
                    aria-label="Limpar filtro de participação"
                    title="Limpar filtro"
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : null}
            </div>
            <div className="flex items-center gap-2">
              <div className="inline-flex shrink-0 rounded-md border border-border bg-card p-0.5" role="group" aria-label="Visualização">
                {(
                  [
                    { id: "lista", label: "Lista", Icone: List },
                    { id: "kanban", label: "Kanban", Icone: Columns3 },
                  ] as const
                ).map(({ id, label, Icone }) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={visao === id}
                    onClick={() => trocarVisao(id)}
                    className={cn(
                      "inline-flex h-9 items-center gap-1.5 rounded px-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      visao === id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    <Icone className="h-4 w-4" />
                    <span className="hidden sm:inline">{label}</span>
                  </button>
                ))}
              </div>
            <label className="relative block min-w-0 flex-1 md:w-72 md:flex-none">
              <span className="sr-only">Buscar unidade</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={busca}
                onChange={(event) => setBusca(event.target.value)}
                placeholder="Buscar unidade"
                className="h-10 w-full rounded-md border border-input bg-card pl-9 pr-9 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              />
              {busca ? (
                <button
                  type="button"
                  onClick={() => setBusca("")}
                  aria-label="Limpar busca"
                  className="absolute right-2 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </label>
            </div>
          </div>

          <Transicao chave={`${error ? "erro" : loading ? "carregando" : "pronto"}-${visao}-${aba}-${faixa}`}>
          {error ? (
            <Card>
              <CardContent className="py-10 text-center">
                <p className="text-sm font-semibold">Não foi possível carregar a pesquisa.</p>
                <p className="mt-1 text-xs text-muted-foreground">{error}</p>
              </CardContent>
            </Card>
          ) : loading ? (
            <ListSkeleton />
          ) : visao === "kanban" ? (
            <ClienteKanban unidades={visiveis} onOpen={setAberta} />
          ) : (
            <ClienteUnidadesTable unidades={visiveis} onOpen={setAberta} />
          )}
          </Transicao>
        </div>
      </div>

      <ClienteUnidadeDetalhe unidade={aberta} grupo={painel?.grupo ?? ""} onClose={fecharDetalhe} />
    </main>
  );
}
