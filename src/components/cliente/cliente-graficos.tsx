"use client";

import { useState } from "react";

import { useEntrada } from "@/src/components/cliente/cliente-motion";
import { cn } from "@/src/lib/utils";

// Escala ordinal de um matiz só (teal BR MED), validada com o validate_palette
// do skill de dataviz (--ordinal, superfície branca): passa em monotonia,
// passo mínimo de luminosidade e contraste da ponta clara. Do mais claro ao
// mais escuro = do menos ao mais avançado.
export const ORDINAL_TEAL = ["#7DB9C7", "#3E98AD", "#00667C"] as const;

export type Segmento = {
  id: string;
  label: string;
  valor: number;
  // Classe de fundo (token) ou cor literal da escala ordinal.
  cor: string;
};

const isHex = (cor: string) => cor.startsWith("#");

// Parte do todo numa barra fina, segmentos separados por 2px de superfície e
// legenda com contagem ao lado (nunca só cor). Passar o mouse num segmento ou
// na linha da legenda destaca o par; clicar chama `onSelect`, se houver.
export function BarraEmpilhada({
  segmentos,
  onSelect,
  selecionado = null,
  selecionados = [],
  ariaLabel,
  variante = "barra",
}: {
  segmentos: Segmento[];
  onSelect?: (id: string) => void;
  // Segmento que está filtrando a tela: fica em destaque enquanto o filtro valer.
  selecionado?: string | null;
  // Variante horizontal: segmentos que a aba/filtro em uso está marcando.
  selecionados?: string[];
  ariaLabel: string;
  variante?: "barra" | "horizontal";
}) {
  const entrou = useEntrada();
  const [hover, setHover] = useState<string | null>(null);
  const foco = hover ?? selecionado;
  const total = segmentos.reduce((acc, item) => acc + item.valor, 0);
  const visiveis = segmentos.filter((item) => item.valor > 0);

  const corDe = (item: Segmento) => (isHex(item.cor) ? { backgroundColor: item.cor } : undefined);

  const ativo = (id: string) => foco === id || selecionados.includes(id);

  if (variante === "horizontal") {
    return (
      <ul role="img" aria-label={ariaLabel} className="space-y-2">
        {segmentos.map((item, index) => {
          const percentual = total > 0 ? Math.round((item.valor / total) * 100) : 0;
          const linha = (
            <>
              <span
                className={cn(
                  "w-28 shrink-0 truncate text-left text-xs text-muted-foreground transition-colors",
                  ativo(item.id) && "font-semibold text-foreground",
                )}
              >
                {item.label}
              </span>
              <span
                className={cn(
                  "h-3 min-w-0 flex-1 overflow-hidden rounded-full bg-muted transition-shadow",
                  ativo(item.id) && "ring-2 ring-primary/40",
                )}
              >
                <span
                  className={cn(
                    "block h-full rounded-full transition-[width] duration-[1200ms] ease-out motion-reduce:transition-none",
                    !isHex(item.cor) && item.cor,
                  )}
                  style={{
                    ...corDe(item),
                    width: `${entrou ? percentual : 0}%`,
                    transitionDelay: `${150 + index * 120}ms`,
                  }}
                />
              </span>
              <span className="w-14 shrink-0 text-right text-xs">
                <span className="font-semibold text-foreground">{item.valor}</span>
                <span className="ml-1 text-muted-foreground">{percentual}%</span>
              </span>
            </>
          );
          const classe = cn(
            "flex w-full items-center gap-2 rounded px-1 py-0.5 transition-colors",
            ativo(item.id) && "bg-muted/70",
            item.valor === 0 && "opacity-50",
          );
          return (
            <li key={item.id} onMouseEnter={() => setHover(item.id)} onMouseLeave={() => setHover(null)}>
              {onSelect && item.valor > 0 ? (
                <button
                  type="button"
                  onClick={() => onSelect(item.id)}
                  className={cn(classe, "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40")}
                >
                  {linha}
                </button>
              ) : (
                <div className={classe}>{linha}</div>
              )}
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <div>
      <div role="img" aria-label={ariaLabel} className="flex h-2.5 gap-[2px] overflow-hidden rounded-full bg-muted">
        {visiveis.map((item, index) => (
          <button
            key={item.id}
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            onMouseEnter={() => setHover(item.id)}
            onMouseLeave={() => setHover(null)}
            onClick={() => onSelect?.(item.id)}
            className={cn(
              "h-full transition-[flex-grow,opacity] duration-[1200ms] ease-out first:rounded-l-full last:rounded-r-full motion-reduce:transition-none",
              !isHex(item.cor) && item.cor,
              foco && foco !== item.id && "opacity-40",
              onSelect ? "cursor-pointer" : "cursor-default",
            )}
            style={{
              ...corDe(item),
              flexGrow: entrou ? item.valor : 0,
              flexBasis: 0,
              transitionDelay: `${150 + index * 120}ms`,
            }}
            title={`${item.label}: ${item.valor}`}
          />
        ))}
      </div>
      <ul className="mt-3 grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2 sm:gap-y-1.5">
        {segmentos.map((item) => {
          const percentual = total > 0 ? Math.round((item.valor / total) * 100) : 0;
          const conteudo = (
            <>
              <span
                className={cn("h-2 w-2 shrink-0 rounded-full", !isHex(item.cor) && item.cor)}
                style={corDe(item)}
              />
              <span className="min-w-0 flex-1 truncate text-left">{item.label}</span>
              <span className="font-semibold text-foreground">{item.valor}</span>
              <span className="w-9 text-right text-muted-foreground">{percentual}%</span>
            </>
          );
          const classe = cn(
            "flex w-full items-center gap-2 rounded px-1 py-0.5 text-xs text-muted-foreground transition-colors",
            foco === item.id && "bg-muted/70 text-foreground",
            item.valor === 0 && "opacity-50",
          );
          return (
            <li key={item.id} onMouseEnter={() => setHover(item.id)} onMouseLeave={() => setHover(null)}>
              {onSelect && item.valor > 0 ? (
                <button
                  type="button"
                  onClick={() => onSelect(item.id)}
                  className={cn(classe, "hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40")}
                >
                  {conteudo}
                </button>
              ) : (
                <div className={classe}>{conteudo}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// Rosca de um valor só (0-100) com o percentual no centro. O arco cresce na entrada.
export function Rosca({ valor, ariaLabel, cor = "#00667C" }: { valor: number; ariaLabel: string; cor?: string }) {
  const entrou = useEntrada();
  const raio = 40;
  const circunferencia = 2 * Math.PI * raio;
  const preenchido = (Math.min(100, Math.max(0, valor)) / 100) * circunferencia;

  return (
    <div role="img" aria-label={ariaLabel} className="relative h-40 w-40 shrink-0">
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="50" cy="50" r={raio} fill="none" strokeWidth="12" className="stroke-muted" />
        <circle
          cx="50"
          cy="50"
          r={raio}
          fill="none"
          strokeWidth="12"
          strokeLinecap="round"
          stroke={cor}
          strokeDasharray={`${entrou ? preenchido : 0} ${circunferencia}`}
          className="transition-[stroke-dasharray] duration-[1200ms] ease-out motion-reduce:transition-none"
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-4xl font-bold tabular-nums text-primary">{valor}%</span>
    </div>
  );
}

export type Zona = {
  id: string;
  label: string;
  valor: number;
  cor: string;
};

// Quantas unidades caem em cada zona de uma escala, da pior à melhor, lado a lado.
// A faixa colorida no topo de cada zona dá a cor; a contagem é o dado. Com `onSelect`, clicar filtra.
export function Zonas({
  zonas,
  selecionada = null,
  onSelect,
  ariaLabel,
}: {
  zonas: Zona[];
  selecionada?: string | null;
  onSelect?: (id: string) => void;
  ariaLabel: string;
}) {
  return (
    <ul role="group" aria-label={ariaLabel} className="grid grid-cols-4 gap-1.5">
      {zonas.map((zona) => {
        const ativa = selecionada === zona.id;
        const classe = cn("flex w-full flex-col items-center rounded-lg px-1.5 pb-2.5 pt-2 text-center transition-colors", zona.valor === 0 && "opacity-50");
        const conteudo = (
          <>
            <span
              className={cn("h-1.5 w-full rounded-full", !isHex(zona.cor) && zona.cor)}
              style={isHex(zona.cor) ? { backgroundColor: zona.cor } : undefined}
            />
            <span className="mt-2 text-2xl font-bold leading-none tabular-nums">{zona.valor}</span>
            <span className="mt-1.5 text-balance text-[0.6875rem] leading-tight text-muted-foreground">{zona.label}</span>
          </>
        );
        return (
          <li key={zona.id} className="min-w-0">
            {onSelect ? (
              <button
                type="button"
                aria-pressed={ativa}
                disabled={zona.valor === 0}
                onClick={() => onSelect(zona.id)}
                className={cn(classe, "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 enabled:hover:bg-muted/70", ativa ? "bg-muted/70 ring-2 ring-primary/40" : "bg-muted/30")}
              >
                {conteudo}
              </button>
            ) : (
              <div className={cn(classe, "bg-muted/30")}>{conteudo}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
