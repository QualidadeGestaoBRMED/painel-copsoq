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
  ariaLabel,
}: {
  segmentos: Segmento[];
  onSelect?: (id: string) => void;
  // Segmento que está filtrando a tela: fica em destaque enquanto o filtro valer.
  selecionado?: string | null;
  ariaLabel: string;
}) {
  const entrou = useEntrada();
  const [hover, setHover] = useState<string | null>(null);
  const foco = hover ?? selecionado;
  const total = segmentos.reduce((acc, item) => acc + item.valor, 0);
  const visiveis = segmentos.filter((item) => item.valor > 0);

  const corDe = (item: Segmento) => (isHex(item.cor) ? { backgroundColor: item.cor } : undefined);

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
