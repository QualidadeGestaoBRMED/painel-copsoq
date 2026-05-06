import { Sparkles } from "lucide-react";

const SUGGESTIONS = [
  "Quais empresas estão travadas há mais tempo?",
  "Quantas pesquisas COPSOQ estão sem quórum?",
  "Em que datas foram abertos cards AEP no último mês?",
  "Quem é o responsável pelas demandas em controle de qualidade?",
];

type Props = {
  onPick: (suggestion: string) => void;
};

export function ChatEmptyState({ onPick }: Props) {
  return (
    <div className="flex flex-col items-center gap-4 py-8 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
        <Sparkles className="h-6 w-6" />
      </div>
      <div className="space-y-1">
        <p className="text-sm font-semibold">Assistente de IA </p>
        <p className="text-xs text-muted-foreground">
          Pergunte sobre as demandas, pesquisas e prazos.
        </p>
      </div>
      <div className="flex w-full flex-col gap-2">
        {SUGGESTIONS.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            onClick={() => onPick(suggestion)}
            className="rounded-md border border-border bg-card px-3 py-2 text-left text-xs text-foreground transition hover:border-primary hover:bg-accent"
          >
            {suggestion}
          </button>
        ))}
      </div>
    </div>
  );
}
