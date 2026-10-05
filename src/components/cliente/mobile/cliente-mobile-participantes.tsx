"use client";

import { useEffect, useState } from "react";

import { ChevronRight, Loader2, Lock, Plus, Search, X } from "lucide-react";

import { useParticipantesCliente } from "@/src/components/cliente/cliente-participantes";
import { BarraAnimada, Contagem } from "@/src/components/cliente/cliente-motion";
import { Chip, ChipRow } from "@/src/components/cliente/mobile/mobile-ui";
import { conviteDoParticipante } from "@/src/core/services/cliente-participantes.service";
import { motivoBloqueioEdicao } from "@/src/core/services/participante-form.service";
import { cn } from "@/src/lib/utils";

type Recorte = "todos" | "respondeu" | "pendente" | "nao_entregue" | "nao_enviado";

const LOTE = 30;

// Participantes no celular: chips no lugar do segmentado + subfiltro, a linha
// inteira é o toque que abre a pessoa (sem botão de lápis) e "adicionar" vira
// botão flutuante. Estado e modais vêm do mesmo hook da versão desktop.
export function ClienteMobileParticipantes({ pesquisaId, coletaAberta }: { pesquisaId: string; coletaAberta: boolean }) {
  const p = useParticipantesCliente(pesquisaId, coletaAberta);
  const [limite, setLimite] = useState(LOTE);

  const recorte: Recorte =
    p.filtro === "respondidos"
      ? "respondeu"
      : p.filtro === "pendentes"
        ? p.filtroConvite === "nao-entregue"
          ? "nao_entregue"
          : p.filtroConvite === "nao-enviado"
            ? "nao_enviado"
            : "pendente"
        : "todos";

  const aplicar = (proximo: Recorte) => {
    p.setFiltro(proximo === "todos" ? "todos" : proximo === "respondeu" ? "respondidos" : "pendentes");
    p.setFiltroConvite(proximo === "nao_entregue" ? "nao-entregue" : proximo === "nao_enviado" ? "nao-enviado" : "todos");
  };

  useEffect(() => setLimite(LOTE), [p.filtro, p.filtroConvite, p.busca]);

  if (!pesquisaId) {
    return <p className="py-10 text-center text-sm text-muted-foreground">Atualize a página para carregar os participantes.</p>;
  }
  if (p.erro && !p.items) {
    return (
      <div className="rounded-2xl border border-border bg-card px-5 py-8 text-center">
        <p className="text-sm font-semibold">Não foi possível carregar os participantes.</p>
        <p className="mt-1 text-xs text-muted-foreground">{p.erro}</p>
        <button type="button" onClick={() => void p.carregar()} className="mt-4 h-10 rounded-full border border-border px-5 text-sm font-medium">
          Tentar novamente
        </button>
      </div>
    );
  }
  if (!p.items) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Carregando participantes…
      </div>
    );
  }

  const items = p.items;
  const responderam = items.filter((item) => item.responded).length;
  const pendentes = items.filter((item) => !item.responded);
  const naoEntregues = pendentes.filter((item) => conviteDoParticipante(item) === "nao_entregue").length;
  const naoEnviados = pendentes.filter((item) => conviteDoParticipante(item) === "nao_enviado").length;
  const taxa = items.length > 0 ? Math.round((responderam / items.length) * 100) : 0;
  const recortes: Array<{ id: Recorte; label: string; contagem: number; cor?: string }> = [
    { id: "todos", label: "Todos", contagem: items.length },
    { id: "respondeu", label: "Respondeu", contagem: responderam, cor: "#00667C" },
    { id: "pendente", label: "Não respondeu", contagem: pendentes.length, cor: "#7DB9C7" },
    ...(naoEntregues > 0 ? [{ id: "nao_entregue" as const, label: "Não entregue", contagem: naoEntregues, cor: "bg-critico" }] : []),
    ...(naoEnviados > 0 ? [{ id: "nao_enviado" as const, label: "Não enviado", contagem: naoEnviados, cor: "bg-border" }] : []),
  ];
  const lista = p.visiveis.slice(0, limite);

  return (
    <div className="space-y-4 pb-20">
      <div className="rounded-2xl border border-border bg-card p-5">
        <p className="text-sm text-muted-foreground">Responderam</p>
        <p className="mt-1 flex items-end gap-2">
          <span className="text-4xl font-bold leading-none tracking-tight">
            <Contagem valor={responderam} />
          </span>
          <span className="pb-0.5 text-sm text-muted-foreground">
            de {items.length} · {taxa}%
          </span>
        </p>
        <BarraAnimada className="mt-3.5 h-2" value={taxa} indicatorClassName="bg-[#00667C]" />
        {naoEntregues > 0 ? (
          <button type="button" onClick={() => aplicar("nao_entregue")} className="mt-3 text-left text-xs font-medium text-critico">
            {naoEntregues === 1 ? "1 convite não foi entregue" : `${naoEntregues} convites não foram entregues`} · ver quem
          </button>
        ) : null}
      </div>

      <div className="space-y-2.5">
        <label className="relative block">
          <span className="sr-only">Buscar participante</span>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={p.busca}
            onChange={(event) => p.setBusca(event.target.value)}
            placeholder="Buscar por nome, setor ou função"
            className="h-11 w-full rounded-full border border-input bg-card pl-10 pr-10 text-[0.9375rem] placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          {p.busca ? (
            <button
              type="button"
              onClick={() => p.setBusca("")}
              aria-label="Limpar busca"
              className="absolute right-1.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </label>
        <ChipRow>
          {recortes.map((item) => (
            <Chip key={item.id} ativo={recorte === item.id} onClick={() => aplicar(item.id)} cor={item.cor} contagem={item.contagem}>
              {item.label}
            </Chip>
          ))}
        </ChipRow>
      </div>

      {p.aviso ? (
        <div className="flex items-start gap-2 rounded-xl bg-primary/10 px-4 py-3 text-sm text-primary">
          <span className="flex-1">{p.aviso}</span>
          <button type="button" onClick={() => p.setAviso(null)} aria-label="Fechar aviso" className="-m-1 p-1">
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {lista.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-5 py-10 text-center text-sm text-muted-foreground">
          {items.length === 0 ? "Nenhum participante cadastrado nesta pesquisa ainda." : "Ninguém neste filtro."}
        </p>
      ) : (
        <ul className="divide-y divide-border/70 overflow-hidden rounded-2xl border border-border bg-card">
          {lista.map((item) => {
            const convite = conviteDoParticipante(item);
            const lotacao = [item.ghe ? `GHE ${item.ghe}` : null, item.sector, item.role].filter(Boolean).join(" · ");
            const bloqueio = motivoBloqueioEdicao(item);
            const conteudo = (
              <>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{item.name || "Sem nome cadastrado"}</p>
                  {lotacao ? <p className="mt-0.5 truncate text-xs text-muted-foreground">{lotacao}</p> : null}
                  {!item.responded && (convite === "nao_entregue" || convite === "nao_enviado") ? (
                    <p className={cn("mt-1 text-xs font-medium", convite === "nao_entregue" ? "text-critico" : "text-muted-foreground")}>
                      {convite === "nao_entregue" ? "Convite não entregue" : "Convite não enviado"}
                    </p>
                  ) : null}
                </div>
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2.5 py-1 text-[0.6875rem] font-semibold",
                    item.responded ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground",
                  )}
                >
                  {item.responded ? "Respondeu" : "Pendente"}
                </span>
                {p.podeGerenciar ? <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" /> : null}
              </>
            );
            return (
              <li key={item.id}>
                {p.podeGerenciar ? (
                  <button
                    type="button"
                    onClick={() => {
                      p.setAcao({ kind: "form", mode: bloqueio ? { kind: "view", item } : { kind: "edit", item } });
                      void p.carregar();
                    }}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-muted/60"
                  >
                    {conteudo}
                  </button>
                ) : (
                  <div className="flex items-center gap-3 px-4 py-3">{conteudo}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {p.visiveis.length > limite ? (
        <button
          type="button"
          onClick={() => setLimite((atual) => atual + LOTE)}
          className="h-11 w-full rounded-full border border-border bg-card text-sm font-semibold text-primary"
        >
          Mostrar mais {Math.min(LOTE, p.visiveis.length - limite)} de {p.visiveis.length - limite}
        </button>
      ) : null}

      <p className="flex items-start gap-1.5 px-1 text-xs text-muted-foreground">
        <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        As respostas são confidenciais: aparece apenas quem já respondeu, nunca o conteúdo.
      </p>

      {p.podeGerenciar ? (
        <button
          type="button"
          onClick={() => p.setAcao({ kind: "form", mode: { kind: "create" } })}
          aria-label="Adicionar participante"
          className="fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] right-5 z-[45] inline-flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-[0_10px_24px_-6px_rgba(0,102,124,0.55)] active:scale-95"
        >
          <Plus className="h-6 w-6" />
        </button>
      ) : null}

      {p.modais}
    </div>
  );
}
