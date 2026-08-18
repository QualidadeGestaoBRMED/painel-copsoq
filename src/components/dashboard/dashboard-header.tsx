import { Sparkles } from "lucide-react";

import { LogoutButton } from "@/src/components/auth/logout-button";

type Props = {
  lastUpdatedAt: string | null;
  onOpenChat?: () => void;
};

function AiAssistantButton({ onClick }: { onClick: () => void }) {
  return (
    <div className="group relative">
      <button
        type="button"
        onClick={onClick}
        aria-label="Abrir assistente de IA"
        className="ai-chip"
        data-aura="true"
      >
        <Sparkles className="relative z-10 h-4 w-4" />
        <span className="relative z-10">Assistente de IA</span>
      </button>

      <div className="pointer-events-none absolute right-0 top-full z-10 mt-2 hidden w-[260px] rounded-[10px] bg-popover p-3 text-[12px] text-popover-foreground shadow-[0px_8px_20px_rgba(25,59,79,0.15)] group-hover:block">
        Use o assistente de IA da BR MED para responder as perguntas que o painel não consegue.
      </div>
    </div>
  );
}

export function DashboardHeader({ lastUpdatedAt, onOpenChat }: Props) {
  // Horário vem do snapshot salvo no banco ou da última sincronização concluída no navegador.
  const lastUpdateLabel = lastUpdatedAt
    ? new Date(lastUpdatedAt).toLocaleString("pt-BR")
    : "aguardando primeira carga";

  return (
    <header className="rounded-lg border border-border bg-card p-4 shadow-sm sm:p-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-8 sm:gap-10">
          {/* width/height explícitos: sem eles o w-auto vale 0 até a imagem
              carregar e o título ao lado salta ~176px para a direita (CLS). */}
          <img
            src="/marca-principal-cor-small.png"
            alt="BR MED Saúde Corporativa"
            width={220}
            height={50}
            className="h-10 w-auto sm:h-11"
          />
          <div className="min-w-0 sm:pl-2">
            <p className="text-lg font-semibold text-foreground sm:text-xl"> Painel Tático/Operacional - NR 01 </p>
            
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {/* Mostra ao usuário a idade operacional dos dados sem exigir botão manual de sync.
              Largura fixa + tabular-nums: o rótulo troca de "aguardando primeira carga"
              para a data quando o snapshot chega, e a variação de largura requebrava esta
              linha do header, deslocando filtros, KPIs e tabela junto (CLS). */}
          <span className="inline-flex w-[17.5rem] items-center justify-center rounded-md border border-border bg-muted px-2 py-1 text-center text-xs tabular-nums text-muted-foreground">
            Última atualização: {lastUpdateLabel}
          </span>
          {onOpenChat ? <AiAssistantButton onClick={onOpenChat} /> : null}
          <LogoutButton />
        </div>
      </div>
    </header>
  );
}
