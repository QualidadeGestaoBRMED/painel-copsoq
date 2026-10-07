import { Dica } from "@/src/components/cliente/cliente-quorum";

// Caixa do detalhe da unidade: título com subtítulo, um espaço opcional à direita e o conteúdo.
export function Secao({ title, description, aside, tour, dica, children }: { title: string; description?: string; aside?: React.ReactNode; tour?: string; dica?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section data-tour={tour} className="rounded-xl border border-border bg-card">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-border/70 px-4 pb-3 pt-4 sm:px-5">
        <div>
          <h3 className="flex items-center gap-1.5 font-display text-[0.9375rem] font-semibold">
            {title}
            {dica ? <Dica texto={dica} rotulo={typeof dica === "string" ? undefined : `Sobre: ${title}`} /> : null}
          </h3>
          {description ? <p className="mt-0.5 text-[0.78125rem] text-muted-foreground">{description}</p> : null}
        </div>
        {aside}
      </header>
      <div className="px-4 py-4 sm:px-5">{children}</div>
    </section>
  );
}
