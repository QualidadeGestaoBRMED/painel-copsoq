"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";

import { ArrowLeft, Printer } from "lucide-react";

import { workSans } from "@/src/app/cliente/fonts";
import { PesquisaVisaoGeral } from "@/src/components/cliente/cliente-pesquisa-visao";
import { Button } from "@/src/components/ui/button";
import { cn } from "@/src/lib/utils";
import type { ClientePesquisa } from "@/src/types/cliente";

// "Exportar relatório": a pesquisa no formato do relatório semanal COPSOQ,
// em tela cheia e pronto para imprimir ou salvar em PDF pelo navegador.
export function ClienteRelatorio({
  pesquisa,
  unidade,
  grupo,
  sigla,
  onClose,
}: {
  pesquisa: ClientePesquisa;
  unidade: string;
  grupo: string;
  sigla: string;
  onClose: () => void;
}) {
  // Escape na captura e parando a propagação: fecha só o relatório, não o modal da unidade por trás.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [onClose]);

  const hoje = new Date().toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" });

  return createPortal(
    <div
      className={cn(
        "relatorio-cliente fixed inset-0 z-[60] animate-fade-in overflow-y-auto bg-[#EBEDEE] motion-reduce:animate-none",
        workSans.variable,
      )}
      role="dialog"
      aria-modal="true"
      aria-label={`Relatório da pesquisa de ${unidade}`}
      // Portal muda o DOM, não a árvore do React: sem isto o clique subiria até o
      // fundo do modal da unidade e o fecharia por trás do relatório.
      onClick={(event) => event.stopPropagation()}
    >
      <div className="relatorio-acoes sticky top-0 z-10 border-b border-border bg-card/90 backdrop-blur">
        <div className="mx-auto flex max-w-[55rem] items-center justify-between gap-3 px-4 py-3">
          <Button variant="ghost" size="sm" onClick={onClose}>
            <ArrowLeft className="h-4 w-4" />
            Voltar<span className="hidden sm:inline"> ao painel</span>
          </Button>
          <Button size="sm" onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            <span className="sm:hidden">Salvar PDF</span>
            <span className="hidden sm:inline">Imprimir / salvar PDF</span>
          </Button>
        </div>
      </div>

      <div className="mx-auto max-w-[55rem] py-0 sm:py-8 print:max-w-none print:py-0">
        <header className="bg-[#193B4F] px-5 pb-10 pt-8 text-white sm:px-12 sm:pb-12 sm:pt-10">
          <div className="flex items-center justify-between gap-6">
            <img src="/marca-principal-branco-small.png" alt="BR MED" width={220} height={50} className="h-8 w-auto" />
            <p className="font-display text-sm tracking-[0.06em] text-white/85">
              <b className="font-medium text-white">{grupo}</b> · COPSOQ
            </p>
          </div>
          <h1 className="mt-14 font-display text-[2.125rem] font-light leading-tight">
            Relatório da pesquisa
            <b className="block font-semibold">{unidade}</b>
          </h1>
          <p className="mt-4 max-w-lg text-[0.9375rem] text-white/75">
            Pesquisa {sigla}: andamento da coleta, participação por grupo e onde reforçar a comunicação.
          </p>
          <p className="mt-10 font-display text-[0.84375rem] font-medium text-white/90">Emitido em {hoje}</p>
        </header>

        <PesquisaVisaoGeral pesquisa={pesquisa} />

        <footer className="flex flex-wrap justify-between gap-2 px-2 pt-6 text-xs text-muted-foreground">
          <span>BR MED · Relatório COPSOQ · {grupo}</span>
          <span>{hoje}</span>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
