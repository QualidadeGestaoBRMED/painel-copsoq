import { percentualGhe } from "@/src/core/services/cliente-narrativa.service";
import { cn } from "@/src/lib/utils";
import type { ClienteQuorumGhe } from "@/src/types/cliente";

// Faixas do quórum (participação mínima), da escala do relatório semanal. É o vocabulário
// único do painel: o card "Quórum de participação", as barras de GHE e as legendas usam
// as mesmas faixas e as mesmas cores, do cinza (longe do mínimo) ao azul mais escuro (100%).
export type Faixa = "atingiu" | "70" | "40" | "0";

export const FAIXAS: Array<{
  id: Faixa;
  label: string;
  // Cor da bolinha/zona: hex ou token de fundo do tema.
  cor: string;
  // Classes prontas para barra (fundo) e texto de destaque.
  barra: string;
  texto: string;
}> = [
  { id: "atingiu", label: "Quórum atingido", cor: "#00667C", barra: "bg-[#00667C]", texto: "text-primary" },
  { id: "70", label: "70–99%", cor: "#3E98AD", barra: "bg-[#3E98AD]", texto: "text-primary" },
  { id: "40", label: "40–69%", cor: "#8FB1BB", barra: "bg-[#8FB1BB]", texto: "text-foreground" },
  { id: "0", label: "Até 39%", cor: "bg-border", barra: "bg-border", texto: "text-foreground" },
];

export const faixaPorId = (id: Faixa) => FAIXAS.find((faixa) => faixa.id === id) ?? FAIXAS[3];

export function faixaDoPercentual(percentual: number, atingiu = false): Faixa {
  if (atingiu || percentual >= 100) return "atingiu";
  if (percentual >= 70) return "70";
  if (percentual >= 40) return "40";
  return "0";
}

export const faixaDoGhe = (ghe: ClienteQuorumGhe): Faixa => faixaDoPercentual(percentualGhe(ghe), ghe.atingido);

export function FaixaPonto({ cor, className }: { cor: string; className?: string }) {
  return (
    <span
      className={cn("h-2 w-2 shrink-0 rounded-full", !cor.startsWith("#") && cor, className)}
      style={cor.startsWith("#") ? { backgroundColor: cor } : undefined}
    />
  );
}

export function FaixasLegenda({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-wrap gap-x-4 gap-y-1 text-[0.6875rem] text-muted-foreground", className)}>
      {[...FAIXAS].reverse().map((faixa) => (
        <span key={faixa.id} className="inline-flex items-center gap-1.5">
          <FaixaPonto cor={faixa.cor} />
          {faixa.label}
        </span>
      ))}
    </div>
  );
}
