"use client";

import { useEntrada } from "@/src/components/cliente/cliente-motion";
import { cn } from "@/src/lib/utils";

// Peças do painel do cliente no celular. Alvo de toque de pelo menos 40px,
// chips no lugar de selects e segmentados, superfícies sem moldura de card.

export function AnelMini({ percentual, atingido, tamanho = 48 }: { percentual: number; atingido: boolean; tamanho?: number }) {
  const entrou = useEntrada();
  const raio = 20;
  const circunferencia = 2 * Math.PI * raio;
  const preenchido = (Math.min(100, Math.max(0, percentual)) / 100) * circunferencia;
  return (
    <div className="relative shrink-0" style={{ width: tamanho, height: tamanho }}>
      <svg viewBox="0 0 48 48" className="h-full w-full -rotate-90">
        <circle cx="24" cy="24" r={raio} fill="none" strokeWidth="5" className="stroke-muted" />
        <circle
          cx="24"
          cy="24"
          r={raio}
          fill="none"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={`${entrou ? preenchido : 0} ${circunferencia}`}
          className={cn(
            "transition-[stroke-dasharray] duration-[1200ms] ease-out motion-reduce:transition-none",
            atingido ? "stroke-primary" : "stroke-[#3E98AD]",
          )}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-[0.6875rem] font-semibold tabular-nums">
        {percentual}%
      </span>
    </div>
  );
}

export function Chip({
  ativo,
  onClick,
  children,
  cor,
  contagem,
}: {
  ativo: boolean;
  onClick: () => void;
  children: React.ReactNode;
  // Bolinha à esquerda: classe de fundo (token) ou cor literal.
  cor?: string;
  contagem?: number;
}) {
  return (
    <button
      type="button"
      aria-pressed={ativo}
      onClick={onClick}
      className={cn(
        "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors active:scale-[0.97]",
        ativo ? "border-foreground bg-foreground text-background" : "border-border bg-card text-foreground",
      )}
    >
      {cor ? (
        <span
          className={cn("h-2 w-2 shrink-0 rounded-full", !cor.startsWith("#") && cor)}
          style={cor.startsWith("#") ? { backgroundColor: cor } : undefined}
        />
      ) : null}
      {children}
      {contagem !== undefined ? (
        <span className={cn("tabular-nums", ativo ? "text-background/70" : "text-muted-foreground")}>{contagem}</span>
      ) : null}
    </button>
  );
}

// Fileira de chips que rola de lado, sem barra de rolagem, encostando nas bordas da tela.
export function ChipRow({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function SecaoMobile({
  titulo,
  descricao,
  children,
  acao,
}: {
  titulo: string;
  descricao?: string;
  children: React.ReactNode;
  acao?: React.ReactNode;
}) {
  return (
    <section>
      <div className="mb-2.5 flex items-end justify-between gap-3 px-1">
        <div className="min-w-0">
          <h3 className="text-[0.9375rem] font-semibold">{titulo}</h3>
          {descricao ? <p className="mt-0.5 text-xs text-muted-foreground">{descricao}</p> : null}
        </div>
        {acao}
      </div>
      {children}
    </section>
  );
}
