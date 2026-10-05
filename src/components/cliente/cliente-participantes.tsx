"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";

import { CheckCircle2, IdCard, Loader2, Lock, Pencil, Plus, Search, X } from "lucide-react";

import { BarraEmpilhada, ORDINAL_TEAL } from "@/src/components/cliente/cliente-graficos";
import { BarraAnimada, Contagem } from "@/src/components/cliente/cliente-motion";
import {
  EnvioModal,
  ExclusaoModal,
  ParticipanteForm,
  type DestinatarioEnvio,
  type FormMode,
} from "@/src/components/dashboard/participantes-panel";
import { Button } from "@/src/components/ui/button";
import { StatusBadge } from "@/src/components/ui/status-badge";
import { conviteDoParticipante } from "@/src/core/services/cliente-participantes.service";
import { motivoBloqueioEdicao } from "@/src/core/services/participante-form.service";
import { normalizeText } from "@/src/core/utils/normalize";
import { cn } from "@/src/lib/utils";
import type { ClienteConvite } from "@/src/types/cliente";
import type { ParticipanteListItem } from "@/src/types/participante";

// Aba de participantes do painel do cliente. A lista é desenhada aqui, no padrão
// do /cliente; formulário, envio de convite e exclusão são os do painel interno
// (mesmas regras, mesma API). Quem pode alterar continua sendo a API que diz
// (`podeGerenciar`, allowlist ALLOWED_EMAILS_NR_01).

type Filtro = "todos" | "respondidos" | "pendentes";
// Mesmas fatias do gráfico "Situação dos convites", para o clique no gráfico e o
// subfiltro falarem a mesma língua. Convite sem status conhecido conta como recebido.
type FiltroConvite = "todos" | "receberam" | "nao-entregue" | "nao-enviado";
type Acao =
  | { kind: "form"; mode: FormMode }
  | { kind: "enviar"; item: DestinatarioEnvio; origem?: "cadastro" | "edicao" }
  | { kind: "excluir"; item: ParticipanteListItem };

const PAGE_SIZE = 25;

const FILTROS: Array<{ value: Filtro; label: string }> = [
  { value: "todos", label: "Todos" },
  { value: "respondidos", label: "Respondeu" },
  { value: "pendentes", label: "Não Respondeu" },
];

const FILTROS_CONVITE: Array<{ value: FiltroConvite; label: string }> = [
  { value: "todos", label: "Todos" },
  { value: "receberam", label: "Receberam" },
  { value: "nao-entregue", label: "Não entregue" },
  { value: "nao-enviado", label: "Não enviado" },
];

const CONVITE: Record<NonNullable<ClienteConvite> | "desconhecido", { label: string; dot: string }> = {
  recebido: { label: "Convite recebido", dot: "bg-primary" },
  nao_entregue: { label: "Convite não entregue", dot: "bg-critico" },
  nao_enviado: { label: "Convite não enviado", dot: "bg-muted-foreground/50" },
  desconhecido: { label: "Convite enviado", dot: "bg-secondary" },
};


const SELECT_CLASS =
  "h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function Segmentado<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
}: {
  options: Array<{ value: T; label: string; count?: number }>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
}) {
  return (
    <div role="group" aria-label={ariaLabel} className="flex w-full rounded-md border border-border bg-muted/40 p-0.5 sm:inline-flex sm:w-auto">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            "inline-flex flex-1 items-center justify-center gap-1.5 rounded px-2 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 sm:flex-none sm:justify-start sm:px-2.5 sm:py-1",
            value === option.value
              ? "bg-primary/10 font-semibold text-primary ring-1 ring-inset ring-primary/40"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {option.label}
          {option.count !== undefined ? <span className="tabular-nums opacity-70">{option.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

// Dois indicadores com gráfico: quanto da equipe já respondeu (barra) e em que
// pé está o convite de quem ainda não respondeu (parte do todo).
type FatiaConvite = "respondeu" | "recebido" | "nao_entregue" | "nao_enviado";

function Resumo({
  items,
  selecionado,
  onSelect,
}: {
  items: ParticipanteListItem[];
  selecionado: FatiaConvite | null;
  onSelect: (fatia: FatiaConvite) => void;
}) {
  const responderam = items.filter((item) => item.responded).length;
  const pendentes = items.filter((item) => !item.responded);
  const taxa = items.length > 0 ? Math.round((responderam / items.length) * 100) : 0;
  const porConvite = (convite: ClienteConvite) => pendentes.filter((item) => conviteDoParticipante(item) === convite).length;
  const naoEntregues = porConvite("nao_entregue");

  return (
    <div className="grid grid-cols-1 overflow-hidden rounded-lg border border-border bg-card lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <div className="px-4 py-5 sm:px-6">
        <p className="text-[0.6875rem] font-semibold uppercase tracking-wide text-muted-foreground">Responderam</p>
        <p className="mt-1.5 text-3xl font-bold leading-none tracking-tight">
          <Contagem valor={responderam} />
          <span className="ml-1.5 text-base font-medium text-muted-foreground">de {items.length} convidados</span>
        </p>
        <p className="mt-1.5 text-xs text-muted-foreground">
          {taxa}% de resposta · {items.length - responderam} ainda podem responder
        </p>
        <BarraAnimada className="mt-4 h-2.5" value={taxa} indicatorClassName="bg-[#00667C]" />
      </div>
      <div className="border-t border-border px-4 py-5 sm:px-6 lg:border-l lg:border-t-0">
        <p className="text-[0.6875rem] font-semibold uppercase tracking-wide text-muted-foreground">Situação dos convites</p>
        <p className="mt-1.5 text-3xl font-bold leading-none tracking-tight">
          <Contagem valor={naoEntregues} />
          <span className={cn("ml-1.5 text-base font-medium", naoEntregues > 0 ? "text-critico" : "text-muted-foreground")}>
            {naoEntregues === 1 ? "convite não entregue" : "convites não entregues"}
          </span>
        </p>
        <div className="mt-4">
          <BarraEmpilhada
            ariaLabel="Participantes por situação do convite"
            selecionado={selecionado}
            onSelect={(id) => onSelect(id as FatiaConvite)}
            segmentos={[
              { id: "respondeu", label: "Respondeu", valor: responderam, cor: ORDINAL_TEAL[2] },
              { id: "recebido", label: "Recebeu, sem resposta", valor: porConvite("recebido") + porConvite(null), cor: ORDINAL_TEAL[0] },
              { id: "nao_entregue", label: "Não entregue", valor: naoEntregues, cor: "bg-critico" },
              { id: "nao_enviado", label: "Não enviado", valor: porConvite("nao_enviado"), cor: "bg-border" },
            ]}
          />
        </div>
      </div>
    </div>
  );
}

// Estado e ações da aba de participantes (carga, filtros, avisos e os modais de
// editar / enviar convite / excluir), compartilhados pela versão desktop e pela
// versão de celular — as duas só desenham.
export function useParticipantesCliente(pesquisaId: string, coletaAberta: boolean) {
  const [items, setItems] = useState<ParticipanteListItem[] | null>(null);
  const [podeGerenciar, setPodeGerenciar] = useState(false);
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [acao, setAcao] = useState<Acao | null>(null);
  const [busca, setBusca] = useState("");
  const [ghe, setGhe] = useState("todos");
  const [filtro, setFiltro] = useState<Filtro>(coletaAberta ? "pendentes" : "todos");
  const [filtroConvite, setFiltroConvite] = useState<FiltroConvite>("todos");
  const [montado, setMontado] = useState(false);

  useEffect(() => setMontado(true), []);

  const carregar = useCallback(async () => {
    if (!pesquisaId) return;
    setLoading(true);
    setErro(null);
    try {
      const response = await fetch(`/api/participantes?cardId=${encodeURIComponent(pesquisaId)}`, { cache: "no-store" });
      const payload = (await response.json().catch(() => ({}))) as {
        participantes?: ParticipanteListItem[];
        podeGerenciar?: boolean;
        error?: string;
      };
      if (!response.ok) throw new Error(payload.error ?? "Não foi possível carregar os participantes.");
      setItems((payload.participantes ?? []).filter((item) => item.active));
      setPodeGerenciar(Boolean(payload.podeGerenciar));
    } catch (error) {
      setErro(error instanceof Error ? error.message : "Não foi possível carregar os participantes.");
    } finally {
      setLoading(false);
    }
  }, [pesquisaId]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  useEffect(() => {
    if (!aviso) return;
    const timer = setTimeout(() => setAviso(null), 8000);
    return () => clearTimeout(timer);
  }, [aviso]);

  // Formulário aberto acompanha o item mais recente da listagem (o aviso de canal lê `last_notification` dele).
  useEffect(() => {
    if (!items || acao?.kind !== "form" || acao.mode.kind === "create") return;
    const mode = acao.mode;
    const fresco = items.find((item) => item.id === mode.item.id);
    if (fresco && fresco !== mode.item) setAcao({ kind: "form", mode: { kind: mode.kind, item: fresco } });
  }, [items, acao]);

  const ghes = useMemo(() => {
    const collator = new Intl.Collator("pt-BR", { numeric: true, sensitivity: "base" });
    return Array.from(new Set((items ?? []).map((item) => item.ghe).filter((v): v is string => Boolean(v)))).sort(
      collator.compare,
    );
  }, [items]);

  const visiveis = useMemo(() => {
    const termo = normalizeText(busca);
    const collator = new Intl.Collator("pt-BR", { sensitivity: "base" });
    return (items ?? [])
      .filter((item) => {
        if (filtro === "respondidos" && !item.responded) return false;
        if (filtro === "pendentes" && item.responded) return false;
        if (filtro === "pendentes" && filtroConvite !== "todos") {
          const convite = conviteDoParticipante(item);
          if (filtroConvite === "receberam" && convite !== "recebido" && convite !== null) return false;
          if (filtroConvite === "nao-entregue" && convite !== "nao_entregue") return false;
          if (filtroConvite === "nao-enviado" && convite !== "nao_enviado") return false;
        }
        if (ghe !== "todos" && item.ghe !== ghe) return false;
        return !termo || normalizeText(`${item.name ?? ""} ${item.sector ?? ""} ${item.role ?? ""}`).includes(termo);
      })
      .sort((a, b) => collator.compare(a.name ?? "", b.name ?? ""));
  }, [items, filtro, filtroConvite, ghe, busca]);

  // Os modais do painel interno são `fixed`; renderizados dentro do modal da
  // unidade eles herdariam a rolagem dele. O portal os põe direto na tela.
  const modais =
    acao && montado
      ? createPortal(
          // O formulário do painel interno foi desenhado sob zoom 1.25; aqui a base
          // já está em 110%, então 1.25 / 1.1 dá o mesmo tamanho final.
          <div className="sm:[zoom:1.136]">
          {acao.kind === "form" ? (
            <ParticipanteForm
              cardId={pesquisaId}
              mode={acao.mode}
              onClose={() => setAcao(null)}
              onExcluir={
                acao.mode.kind === "edit"
                  ? () => {
                      const item = (acao.mode as { item: ParticipanteListItem }).item;
                      setAcao({ kind: "excluir", item });
                    }
                  : undefined
              }
              onSaved={(mensagem, salvo, origem) => {
                setAviso(mensagem);
                void carregar();
                setAcao({ kind: "enviar", item: salvo, origem });
              }}
            />
          ) : acao.kind === "enviar" ? (
            <EnvioModal
              cardId={pesquisaId}
              item={acao.item}
              origem={acao.origem}
              onClose={() => setAcao(null)}
              onEnviado={(mensagem) => {
                setAcao(null);
                setAviso(mensagem);
                void carregar();
              }}
              onDesatualizado={() => void carregar()}
            />
          ) : (
            <ExclusaoModal
              item={acao.item}
              onClose={() => setAcao(null)}
              onExcluido={(mensagem) => {
                setAcao(null);
                setAviso(mensagem);
                void carregar();
              }}
            />
          )}
          </div>,
          document.body,
        )
      : null;

  return {
    items,
    podeGerenciar,
    loading,
    erro,
    aviso,
    setAviso,
    setAcao,
    busca,
    setBusca,
    ghe,
    setGhe,
    ghes,
    filtro,
    setFiltro,
    filtroConvite,
    setFiltroConvite,
    visiveis,
    carregar,
    modais,
  };
}

export type ParticipantesCliente = ReturnType<typeof useParticipantesCliente>;

export function ClienteParticipantes({ pesquisaId, coletaAberta }: { pesquisaId: string; coletaAberta: boolean }) {
  const {
    items,
    podeGerenciar,
    loading,
    erro,
    aviso,
    setAviso,
    setAcao,
    busca,
    setBusca,
    ghe,
    setGhe,
    ghes,
    filtro,
    setFiltro,
    filtroConvite,
    setFiltroConvite,
    visiveis,
    carregar,
    modais,
  } = useParticipantesCliente(pesquisaId, coletaAberta);
  const [page, setPage] = useState(1);

  useEffect(() => setPage(1), [filtro, filtroConvite, ghe, busca]);

  if (!pesquisaId) {
    return (
      <div className="rounded-lg border border-border bg-card px-6 py-10 text-center text-sm text-muted-foreground">
        Atualize a página para carregar os participantes.
      </div>
    );
  }

  if (erro && !items) {
    return (
      <div className="rounded-lg border border-border bg-card px-6 py-10 text-center">
        <p className="text-sm font-semibold">Não foi possível carregar os participantes.</p>
        <p className="mt-1 text-xs text-muted-foreground">{erro}</p>
        <Button variant="outline" size="sm" className="mt-4" onClick={() => void carregar()}>
          Tentar novamente
        </Button>
      </div>
    );
  }

  if (!items) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-lg border border-border bg-card px-6 py-16 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Carregando participantes…
      </div>
    );
  }

  const totalPages = Math.max(1, Math.ceil(visiveis.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * PAGE_SIZE;
  const pageRows = visiveis.slice(start, start + PAGE_SIZE);
  // O gráfico destaca a fatia que corresponde ao filtro em uso.
  const fatiaSelecionada: FatiaConvite | null =
    filtro === "respondidos"
      ? "respondeu"
      : filtro === "pendentes"
        ? filtroConvite === "receberam"
          ? "recebido"
          : filtroConvite === "nao-entregue"
            ? "nao_entregue"
            : filtroConvite === "nao-enviado"
              ? "nao_enviado"
              : null
        : null;
  const contagem: Record<Filtro, number> = {
    todos: items.length,
    respondidos: items.filter((item) => item.responded).length,
    pendentes: items.filter((item) => !item.responded).length,
  };


  return (
    <div className="space-y-4">
      <Resumo
        items={items}
        selecionado={fatiaSelecionada}
        onSelect={(fatia) => {
          setFiltro(fatia === "respondeu" ? "respondidos" : "pendentes");
          setFiltroConvite(
            fatia === "recebido" ? "receberam" : fatia === "nao_entregue" ? "nao-entregue" : fatia === "nao_enviado" ? "nao-enviado" : "todos",
          );
        }}
      />

      <section className="overflow-hidden rounded-lg border border-border bg-card">
        <header className="flex flex-wrap items-end justify-between gap-3 border-b border-border px-4 py-3 sm:px-6">
          <div>
            <h3 className="text-sm font-semibold">Participantes</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {podeGerenciar ? "Clique no lápis para alterar um cadastro e ver as atividades." : "Lista de colaboradores convidados."}
            </p>
          </div>
          {podeGerenciar ? (
            <Button size="sm" className="w-full sm:w-auto" onClick={() => setAcao({ kind: "form", mode: { kind: "create" } })}>
              <Plus className="h-4 w-4" />
              Adicionar participante
            </Button>
          ) : null}
        </header>

        <div className="space-y-2 border-b border-border px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative w-full min-w-0 flex-1 sm:w-auto sm:min-w-[13.75rem]">
              <span className="sr-only">Buscar participante</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={busca}
                onChange={(event) => setBusca(event.target.value)}
                placeholder="Buscar por nome, setor, função…"
                className="h-9 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </label>
            <select className={cn(SELECT_CLASS, "w-full sm:w-auto")} value={ghe} onChange={(event) => setGhe(event.target.value)} aria-label="GHE">
              <option value="todos">Todos os GHEs</option>
              {ghes.map((item) => (
                <option key={item} value={item}>
                  GHE {item}
                </option>
              ))}
            </select>
            <Segmentado
              ariaLabel="Filtro"
              options={FILTROS.map((option) => ({ ...option, count: contagem[option.value] }))}
              value={filtro}
              onChange={(value) => {
                setFiltro(value);
                setFiltroConvite("todos");
              }}
            />
            {loading ? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /> : null}
          </div>
          {filtro === "pendentes" ? (
            <div className="flex flex-col gap-1.5 text-xs text-muted-foreground sm:flex-row sm:flex-wrap sm:items-center sm:gap-2">
              <span>Convite:</span>
              <Segmentado ariaLabel="Filtro de convite" options={FILTROS_CONVITE} value={filtroConvite} onChange={setFiltroConvite} />
            </div>
          ) : null}
        </div>

        {aviso ? (
          <div className="flex animate-fade-in items-start gap-2 border-b border-border bg-primary/10 px-4 py-2.5 text-sm text-primary sm:px-6">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="flex-1">{aviso}</span>
            <button type="button" onClick={() => setAviso(null)} aria-label="Fechar aviso" className="text-primary/70 hover:text-primary">
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : null}

        {pageRows.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-muted-foreground sm:px-6">
            {items.length === 0 ? "Nenhum participante cadastrado nesta pesquisa ainda." : "Nenhum participante bate com o filtro."}
          </p>
        ) : (
          <ul key={`${filtro}-${filtroConvite}-${ghe}-${safePage}`} className="animate-fade-in divide-y divide-border/70">
            {pageRows.map((item) => {
              const convite = CONVITE[conviteDoParticipante(item) ?? "desconhecido"];
              const lotacao = [item.ghe ? `GHE ${item.ghe}` : null, item.sector, item.role].filter(Boolean).join(" · ");
              const bloqueio = motivoBloqueioEdicao(item);
              return (
                <li
                  key={item.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3 transition-colors hover:bg-muted/30 sm:flex sm:flex-wrap sm:gap-x-6 sm:px-6"
                >
                  <div className="col-start-1 min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{item.name || "Sem nome cadastrado"}</p>
                    {lotacao ? <p className="mt-0.5 truncate text-xs text-muted-foreground">{lotacao}</p> : null}
                  </div>
                  {/* No celular, convite e resposta dividem a segunda linha; do sm em diante o
                      invólucro some (`contents`) e os dois voltam a ser colunas da linha. */}
                  <div className="col-start-1 flex flex-wrap items-center gap-x-3 gap-y-1 sm:contents">
                    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground sm:w-44">
                      <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", convite.dot)} />
                      {convite.label}
                    </span>
                    <StatusBadge tone={item.responded ? "success" : "muted"} className="justify-center sm:w-28">
                      {item.responded ? "Respondeu" : "Não respondeu"}
                    </StatusBadge>
                  </div>
                  {podeGerenciar ? (
                    <button
                      type="button"
                      onClick={() => {
                        setAcao({ kind: "form", mode: bloqueio ? { kind: "view", item } : { kind: "edit", item } });
                        void carregar();
                      }}
                      title={bloqueio ? `${bloqueio} Você ainda pode ver os dados e as atividades.` : "Alterar cadastro e ver atividades"}
                      aria-label={bloqueio ? "Ver participante" : "Editar participante"}
                      className="col-start-2 row-span-2 row-start-1 inline-flex h-9 w-9 items-center justify-center rounded-md border border-border text-muted-foreground transition-colors hover:border-primary/40 hover:bg-primary/5 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 sm:h-8 sm:w-8"
                    >
                      {bloqueio ? <IdCard className="h-4 w-4" /> : <Pencil className="h-4 w-4" />}
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}

        <div className="flex flex-col gap-3 border-t border-border px-4 py-3 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p className="inline-flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5" />
            As respostas são confidenciais: aqui aparece apenas quem já respondeu, nunca o conteúdo.
          </p>
          {visiveis.length > PAGE_SIZE ? (
            <div className="flex items-center gap-2">
              <span>
                {start + 1}-{start + pageRows.length} de {visiveis.length}
              </span>
              <Button variant="outline" size="sm" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                Anterior
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Próxima
              </Button>
            </div>
          ) : null}
        </div>
      </section>

      {modais}
    </div>
  );
}
