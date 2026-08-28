"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { ChevronDown, Loader2, TriangleAlert } from "lucide-react";

import { Progress } from "@/src/components/ui/progress";
import {
  QUORUM_VISTA_OPTIONS,
  type QuorumVistaAlias,
} from "@/src/core/constants/quorum.constants";
import { cn } from "@/src/lib/utils";
import type { QuorumData, QuorumGheAgregado, QuorumSetor, QuorumStatus } from "@/src/types/dashboard";

// O snapshot pré-calculado serve de pintura instantânea enquanto a chamada ao
// vivo ainda não voltou. O snapshot vem por setor (nível bruto do webhook);
// como o painel não mostra mais setor, colapsamos os setores em GHE para
// o fallback bater com a visão oficial. O quórum do GHE passa a ser o do próprio
// GHE (respostas ≥ meta somada dos setores).
function statusFromSnapshot(data: QuorumData): QuorumStatus {
  const respostas_por_ghe: Record<string, QuorumGheAgregado> = {};
  for (const [ghe, grupo] of Object.entries(data.respostas_por_ghe ?? {})) {
    const agg = (grupo.setores ?? []).reduce(
      (acc, setor) => ({
        total_colaboradores: acc.total_colaboradores + setor.total_colaboradores,
        respostas: acc.respostas + setor.respostas,
        minimo_requerido: acc.minimo_requerido + setor.minimo_requerido,
      }),
      { total_colaboradores: 0, respostas: 0, minimo_requerido: 0 },
    );
    respostas_por_ghe[ghe] = { ...agg, quorum_atingido: agg.respostas >= agg.minimo_requerido };
  }
  return {
    fase: "",
    avaliacao_id: data.card_id,
    quorum_atingido: Object.values(respostas_por_ghe).every((ghe) => ghe.quorum_atingido),
    total_vidas: data.total_vidas,
    total_respostas: data.total_respostas,
    politica_amostragem: "hibrida",
    agrupamento: "por_ghe",
    respostas_por_ghe,
  };
}

// Respostas a mais não compensam a falta de outro grupo: cada bucket
// contribui no máximo com o próprio mínimo. Vale para setor, GHE e geral.
function considered(respostas: number, minimo: number) {
  return Math.min(respostas, minimo);
}

// `respostas_por_ghe` é um objeto, então a ordem que chega é a que o serializador
// da API entregou — nenhuma garantia. Ordenamos na exibição.
const rotuloCollator = new Intl.Collator("pt-BR", { numeric: true, sensitivity: "base" });

function numeroDoGhe(label: string) {
  const match = /\d+/.exec(label);
  return match ? Number(match[0]) : null;
}

// Os GHEs vão até "GHE 29" nos dados reais, e no alfabeto "GHE 10" vem antes de
// "GHE 2" — por isso comparamos o número extraído, não a string. Buckets sem
// número (o "N/A" de quem ficou sem GHE) vão para o fim.
function compareGhe(a: string, b: string) {
  const na = numeroDoGhe(a);
  const nb = numeroDoGhe(b);
  if (na === null && nb === null) return rotuloCollator.compare(a, b);
  if (na === null) return 1;
  if (nb === null) return -1;
  if (na !== nb) return na - nb;
  return rotuloCollator.compare(a, b);
}

function aggregate(data: QuorumStatus) {
  let consideradas = 0;
  let minimo = 0;
  if (data.agrupamento === "geral") {
    minimo = data.minimo_requerido ?? 0;
    consideradas = considered(data.total_respostas, minimo);
  } else if (data.agrupamento === "por_ghe") {
    for (const ghe of Object.values(data.respostas_por_ghe ?? {}) as QuorumGheAgregado[]) {
      consideradas += considered(ghe.respostas, ghe.minimo_requerido);
      minimo += ghe.minimo_requerido;
    }
  } else {
    for (const ghe of Object.values(data.respostas_por_ghe ?? {}) as Array<{ setores: QuorumSetor[] }>) {
      for (const setor of ghe.setores ?? []) {
        consideradas += considered(setor.respostas, setor.minimo_requerido);
        minimo += setor.minimo_requerido;
      }
    }
  }
  const percentual = minimo > 0 ? (consideradas / minimo) * 100 : 0;
  return { consideradas, minimo, percentual };
}

function Segmented<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  disabled = false,
}: {
  options: ReadonlyArray<{ alias: T; label: string }>;
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  disabled?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        "inline-flex rounded-md border border-border bg-muted/40 p-0.5",
        disabled && "opacity-50",
      )}
    >
      {options.map((option) => (
        <button
          key={option.alias}
          type="button"
          disabled={disabled}
          aria-pressed={value === option.alias}
          onClick={() => onChange(option.alias)}
          className={cn(
            "rounded px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
            disabled && "cursor-not-allowed",
            value === option.alias
              ? "bg-card text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

// Linha "respostas / meta" com barra — reutilizada por setor, GHE e geral.
function MetaBar({
  label,
  respostas,
  minimo,
  atingido,
}: {
  label: string;
  respostas: number;
  minimo: number;
  atingido: boolean;
}) {
  const percentual = minimo > 0 ? (considered(respostas, minimo) / minimo) * 100 : 100;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="font-medium">{label}</span>
        <span className={cn("tabular-nums", atingido ? "font-semibold text-primary" : "text-muted-foreground")}>
          {Math.round(percentual)}%
        </span>
      </div>
      <Progress
        className="mt-1 h-1.5"
        value={percentual}
        indicatorClassName={atingido ? "bg-primary" : "bg-amber-400"}
      />
    </div>
  );
}

function QuorumBody({ data }: { data: QuorumStatus }) {
  if (data.agrupamento === "geral") {
    return (
      <div className="mt-3">
        <MetaBar
          label="Geral"
          respostas={data.total_respostas}
          minimo={data.minimo_requerido ?? 0}
          atingido={data.quorum_atingido}
        />
      </div>
    );
  }

  if (data.agrupamento === "por_ghe") {
    const ghes = (Object.entries(data.respostas_por_ghe ?? {}) as Array<[string, QuorumGheAgregado]>).sort(
      ([a], [b]) => compareGhe(a, b),
    );
    return (
      <div className="mt-3 space-y-2">
        {ghes.map(([gheName, ghe]) => (
          <MetaBar
            key={gheName}
            label={gheName}
            respostas={ghe.respostas}
            minimo={ghe.minimo_requerido}
            atingido={ghe.quorum_atingido}
          />
        ))}
      </div>
    );
  }

  const ghes = (Object.entries(data.respostas_por_ghe ?? {}) as Array<[string, { setores: QuorumSetor[] }]>).sort(
    ([a], [b]) => compareGhe(a, b),
  );
  return (
    <div className="mt-3 space-y-3">
      {ghes.map(([gheName, ghe]) => (
        <div key={gheName}>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{gheName}</p>
          <div className="mt-1.5 space-y-2">
            {[...(ghe.setores ?? [])]
              .sort((a, b) => rotuloCollator.compare(a.setor, b.setor))
              .map((setor) => (
                <MetaBar
                  key={setor.setor}
                  label={setor.setor}
                  respostas={setor.respostas}
                  minimo={setor.minimo_requerido}
                  atingido={setor.quorum_atingido}
                />
              ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function InfoTooltip() {
  return (
    <span className="group relative inline-flex items-center">
      <span
        tabIndex={0}
        className="inline-flex h-3.5 w-3.5 cursor-help items-center justify-center rounded-full border border-border text-[9px] font-semibold text-muted-foreground"
        aria-label="Sobre o cálculo do quórum"
      >
        ?
      </span>
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-0 z-50 mb-2 w-96 space-y-2 rounded-md border border-border bg-popover p-3 text-left text-[11px] leading-snug text-popover-foreground opacity-0 shadow-md transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100"
      >
        <p>
          O valor é medido pelas respostas <strong className="text-foreground">por GHE</strong>, e cada um deles possui uma <strong className="text-foreground">meta mínima</strong>. <strong className="text-foreground">O quórum</strong> só é <strong className="text-foreground">atingido</strong> quando <strong className="text-foreground">todos os GHEs batem sua meta</strong>.
        </p>
        <p>
          <strong className="text-foreground">Lembre-se:</strong> as respostas a mais (excedentes) de um GHE não compensam a falta de resposta em outro GHE.
        </p>
        <p className="font-semibold text-foreground">Por exemplo: 3 GHEs</p>
        <p>
          <strong className="text-foreground">GHE A</strong> tem meta de 4 respostas e recebeu 10 ✅
        </p>
        <p>
          <strong className="text-foreground">GHE B</strong> tem meta de 2 respostas e recebeu 6 ✅
        </p>
        <p>
          <strong className="text-foreground">GHE C</strong> tem meta de 1 resposta e recebeu 0 <span className="font-bold text-destructive">X</span>
        </p>
        <p>
          <strong className="text-foreground">Resultado:</strong> 6 de 7 respostas necessárias; <strong className="text-foreground">quórum não atingido por conta do GHE C</strong>, mesmo com 16 respostas no total.
        </p>
        <p className="mt-1 border-t border-border pt-2 text-muted-foreground">
          <strong className="text-foreground">Nota:</strong> a regra vigente é a <strong className="text-foreground">por GHE</strong> (acima), com metodologia <strong className="text-foreground">híbrida</strong>. Os demais agrupamentos (Por setor, Geral) são apenas <strong className="text-foreground">simulação</strong> — não alteram o quórum oficial em processamento.
        </p>
      </span>
    </span>
  );
}

export function QuorumLivePanel({ cardId, initialData }: { cardId: string; initialData?: QuorumData | null }) {
  // Snapshot pré-calculado = método antigo. É a pintura inicial e também o
  // fallback quando o endpoint novo está fora do ar. Vem por setor, mas já é
  // colapsado em GHE por statusFromSnapshot para casar com a visão oficial.
  const snapshot = useMemo(() => (initialData ? statusFromSnapshot(initialData) : null), [initialData]);

  // Recolhido por padrão: o modal do card já abre uma demanda sozinho
  // (defaultOpenDemand), então montar este painel disparava uma consulta ao
  // servidor a cada card aberto, mesmo quando o operador nunca olhava o quórum.
  // Agora a consulta só sai quando ele expande.
  const [open, setOpen] = useState(false);

  // Abre na visão oficial (por GHE).
  const [vista, setVista] = useState<QuorumVistaAlias>("ghe");
  const [data, setData] = useState<QuorumStatus | null>(snapshot);
  // "live" = veio do endpoint novo; "fallback" = snapshot antigo porque a API caiu.
  // Começa neutro (null): o aviso de indisponível só aparece após um fetch falhar,
  // nunca durante a carga inicial — mesmo já mostrando o snapshot como prévia.
  const [source, setSource] = useState<"live" | "fallback" | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  // Guarda contra corrida: só a última requisição disparada aplica seu resultado.
  const requestSeq = useRef(0);
  // O que já veio do endpoint ao vivo. Recolher e reabrir o mesmo agrupamento não
  // repete a consulta; trocar de agrupamento ou pedir "Tentar novamente" sim.
  // Fallback não marca: se a API estava fora, reabrir tenta de novo.
  const fetchKey = `${cardId}|${vista}|${reloadKey}`;
  const fetchedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (fetchedKeyRef.current === fetchKey) return;

    const seq = ++requestSeq.current;
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    // Endpoint indisponível → volta ao snapshot (já colapsado em GHE), forçando
    // a visão por GHE, que é a única que o fallback consegue reconstruir.
    const fallbackToSnapshot = () => {
      if (!snapshot) return false;
      setData(snapshot);
      setSource("fallback");
      setError(null);
      setVista("ghe");
      return true;
    };

    fetch(`/api/quorum?cardId=${encodeURIComponent(cardId)}&vista=${vista}&politica=hibrida`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        const payload = await res.json().catch(() => ({}));
        if (seq !== requestSeq.current) return;
        if (res.ok) {
          setData(payload as QuorumStatus);
          setSource("live");
          fetchedKeyRef.current = fetchKey;
          return;
        }
        // 5xx/502 = API/serviço fora do ar → fallback. 4xx (404/422/429) são
        // respostas legítimas do endpoint no ar (ex.: "execute o webhook"),
        // então mostramos a mensagem em vez de mascarar com dado antigo.
        if (res.status >= 500 && fallbackToSnapshot()) return;
        setError(payload.error ?? "Não foi possível carregar o quórum.");
      })
      .catch((err) => {
        if (controller.signal.aborted || seq !== requestSeq.current) return;
        // Falha de rede (API não respondeu) → fallback para o método antigo.
        if (fallbackToSnapshot()) return;
        setError(err instanceof Error ? err.message : "Falha ao carregar o quórum.");
      })
      .finally(() => {
        if (seq === requestSeq.current) setLoading(false);
      });
    return () => controller.abort();
  }, [open, fetchKey, snapshot]);

  const summary = useMemo(() => (data ? aggregate(data) : null), [data]);
  const offline = source === "fallback";

  return (
    <div className="mt-4 border-t border-border pt-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          {/* O toggle fica dentro desta linha, mas o InfoTooltip continua fora do
              <button>: ele é focável, e aninhar controle dentro de botão além de
              inválido faria o "?" abrir/fechar o painel. */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpen((current) => !current)}
              className="inline-flex items-center gap-1.5 rounded text-[11px] font-semibold uppercase tracking-wide text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              Quórum da pesquisa
              <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-180")} />
            </button>
            <InfoTooltip />
            {!offline && data?.fase ? (
              <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                {data.fase}
              </span>
            ) : null}
            {loading ? <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" /> : null}
            {/* Recolhido depois de já ter carregado: mantém o número à vista sem
                custar outra consulta. Antes do primeiro fetch não há o que mostrar. */}
            {!open && source && summary ? (
              <span
                className={cn(
                  "text-xs font-semibold tabular-nums",
                  data?.quorum_atingido ? "text-primary" : "text-muted-foreground",
                )}
              >
                {Math.round(summary.percentual)}%
              </span>
            ) : null}
          </div>
          {open && summary ? (
            <p className="text-xs text-muted-foreground">
              {summary.consideradas} de {summary.minimo} respostas necessárias
              {data ? ` · ${data.total_respostas}/${data.total_vidas} vidas` : ""}
            </p>
          ) : null}
        </div>
        {open && summary ? (
          <p
            className={cn(
              "text-lg font-bold leading-none tabular-nums",
              data?.quorum_atingido ? "text-primary" : "text-foreground",
            )}
          >
            {Math.round(summary.percentual)}%
          </p>
        ) : null}
      </div>

      {open ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <Segmented options={QUORUM_VISTA_OPTIONS} value={vista} onChange={setVista} ariaLabel="Agrupamento" disabled={offline} />
        </div>
      ) : null}

      {open && offline ? (
        <p className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
          <TriangleAlert className="h-3 w-3 shrink-0 text-amber-500" />
          API de quórum indisponível — exibindo o último snapshot consolidado (por GHE).
          <button
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
            className="font-medium text-primary underline underline-offset-2 hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            Tentar novamente
          </button>
        </p>
      ) : null}

      {open && summary ? <Progress className="mt-3 h-1.5" value={Math.min(100, summary.percentual)} /> : null}

      {open ? (
        error ? (
          <p className="mt-3 text-xs text-muted-foreground">{error}</p>
        ) : data ? (
          <div className={cn(loading && "opacity-60 transition-opacity")}>
            <QuorumBody data={data} />
          </div>
        ) : loading ? (
          <p className="mt-3 text-xs text-muted-foreground">Carregando quórum…</p>
        ) : null
      ) : null}
    </div>
  );
}
