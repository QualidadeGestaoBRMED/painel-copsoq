"use client";

import { useEffect, useState } from "react";

import { cn } from "@/src/lib/utils";

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// Vira true no frame seguinte à montagem: o primeiro paint sai com o valor
// zerado e a transição CSS leva até o valor real. Com "reduzir movimento" no
// sistema, já nasce true e nada anima.
export function useEntrada() {
  const [entrou, setEntrou] = useState(false);
  useEffect(() => {
    if (prefersReducedMotion()) {
      setEntrou(true);
      return;
    }
    let segundo = 0;
    const primeiro = requestAnimationFrame(() => {
      segundo = requestAnimationFrame(() => setEntrou(true));
    });
    return () => {
      cancelAnimationFrame(primeiro);
      cancelAnimationFrame(segundo);
    };
  }, []);
  return entrou;
}

// Número que sobe de 0 até o alvo (ease-out), acompanhando as barras.
export function useContagem(alvo: number, duracao = 1500) {
  const [valor, setValor] = useState(0);
  useEffect(() => {
    if (prefersReducedMotion() || alvo === 0) {
      setValor(alvo);
      return;
    }
    let frame = 0;
    const inicio = performance.now();
    const passo = (agora: number) => {
      const t = Math.min(1, (agora - inicio) / duracao);
      setValor(Math.round(alvo * (1 - Math.pow(1 - t, 3))));
      if (t < 1) frame = requestAnimationFrame(passo);
    };
    frame = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(frame);
  }, [alvo, duracao]);
  return valor;
}

export function Contagem({ valor, sufixo = "" }: { valor: number; sufixo?: string }) {
  const atual = useContagem(valor);
  return (
    <>
      {atual.toLocaleString("pt-BR")}
      {sufixo}
    </>
  );
}

// Barra de progresso que cresce do zero ao montar. `atraso` escalona barras vizinhas.
export function BarraAnimada({
  value,
  className,
  indicatorClassName,
  atraso = 0,
}: {
  value: number;
  className?: string;
  indicatorClassName?: string;
  atraso?: number;
}) {
  const entrou = useEntrada();
  const largura = Math.min(100, Math.max(0, value));
  return (
    <div className={cn("h-2 overflow-hidden rounded-full bg-muted", className)}>
      <div
        className={cn(
          "h-full rounded-full bg-primary transition-[width] duration-[1200ms] ease-out motion-reduce:transition-none",
          indicatorClassName,
        )}
        style={{ width: `${entrou ? largura : 0}%`, transitionDelay: `${atraso}ms` }}
      />
    </div>
  );
}
