"use client";

import { useEffect, useRef, useState } from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { ArrowLeft, ChevronDown, CircleCheck, Download, Search, Send, TriangleAlert } from "lucide-react";

import { Button } from "@/src/components/ui/button";
import { Card, CardContent } from "@/src/components/ui/card";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";
import { fetchCardDetails } from "@/src/core/repositories/pipefy.repository";
import { slugify } from "@/src/core/utils/normalize";
import { pipefyCardUrl } from "@/src/core/utils/pipefy";
import { hasDashboardReturnState } from "@/src/lib/dashboard-return-state";
import { cn } from "@/src/lib/utils";
import type { CardDetails } from "@/src/types/dashboard";

type Phase = "input" | "review" | "done";

type Destinatario = { email: string; nome: string };

type Elegibilidade =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "inelegivel"; nomeEmpresa: string; status: string | null; descricao: string | null }
  | {
      kind: "elegivel";
      nomeEmpresa: string;
      totalDestinatarios: number;
      destinatarios: Destinatario[];
      ultimoEnvioEm: string | null;
    };

type Resultado = {
  protocolo: string | null;
  solicitadoPor: string | null;
  enviadosPara: number;
  enviadoEm: string;
  title: string;
  cardId: string;
  nomeEmpresa: string | null;
};

const STEPS = ["Buscar card", "Revisar", "Confirmar"];

function StepIndicator({ phase }: { phase: Phase }) {
  const active = phase === "input" ? 0 : phase === "review" ? 1 : 2;
  return (
    <ol className="flex flex-wrap items-center justify-center gap-2">
      {STEPS.map((label, index) => {
        const done = phase === "done" || index < active;
        const current = !done && index === active;
        return (
          <li key={label} className="flex items-center gap-2">
            <span
              className={cn(
                "flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold",
                done && "bg-primary/10 text-primary",
                current && "bg-primary text-primary-foreground",
                !done && !current && "bg-muted text-muted-foreground",
              )}
            >
              {index + 1}
            </span>
            <span className={cn("text-xs font-medium", !done && !current && "text-muted-foreground")}>{label}</span>
            {index < STEPS.length - 1 ? <span className="h-px w-6 bg-border sm:w-10" /> : null}
          </li>
        );
      })}
    </ol>
  );
}

function humanizeSeconds(totalSeconds: number) {
  const seconds = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.round((seconds % 3600) / 60);
  if (hours > 0 && minutes > 0) return `${hours}h${minutes}min`;
  if (hours > 0) return `${hours}h`;
  if (minutes > 0) return `${minutes}min`;
  return `${seconds}s`;
}

// A API externa manda o motivo em texto livre com durações cruas em segundos
// (ex.: "aguarde mais 19668s"). Reformata só os números "NNNs" embutidos —
// não depende de casar a frase inteira, então sobrevive a mudanças de texto
// do lado deles, desde que continuem usando segundos com o sufixo "s".
function formatSecondsInText(text: string) {
  return text.replace(/(\d+)s\b/g, (_match, digits: string) => humanizeSeconds(Number(digits)));
}

function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      {/* break-words: valores sem espaço (e-mails) quebram dentro da coluna
          em vez de vazar da borda do box. */}
      <p className="mt-0.5 break-words text-sm font-medium">{children}</p>
    </div>
  );
}

export default function ReenvioPageClient({ initialCardId }: { initialCardId?: string }) {
  const router = useRouter();
  // Igual a /participantes: quem chegou pelo modal deixou um snapshot do painel
  // para trás, então o voltar é history.back() e devolve a tela como estava.
  // Chegou por URL direta/favorito, não há o que restaurar e o voltar é um link
  // normal. Só depois de montar, para não divergir do SSR.
  const [podeVoltarNoHistorico, setPodeVoltarNoHistorico] = useState(false);
  const [phase, setPhase] = useState<Phase>("input");
  const [cardId, setCardId] = useState(initialCardId ?? "");
  const [card, setCard] = useState<CardDetails | null>(null);
  const [elegibilidade, setElegibilidade] = useState<Elegibilidade | null>(null);
  const [showDestinatarios, setShowDestinatarios] = useState(false);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [busy, setBusy] = useState(false);
  // Separado de `busy`: esse só fica true durante o POST de confirmação em
  // si, não durante a busca/consulta de elegibilidade — senão o botão mostra
  // "Enviando..." antes de qualquer envio de verdade ter começado.
  const [confirming, setConfirming] = useState(false);
  const [downloadingRecibo, setDownloadingRecibo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Guard síncrono: `busy` (estado) só reflete no DOM (disabled do botão) no
  // próximo render, o que deixa uma janela de alguns ms para um duplo clique
  // dar 2 disparos antes do React repintar. O ref é lido/escrito na hora,
  // sem esperar render nenhum.
  const confirmingRef = useRef(false);

  const podeConfirmar = elegibilidade?.kind === "elegivel";

  async function consultarElegibilidade(id: string) {
    setElegibilidade({ kind: "loading" });
    try {
      const response = await fetch(`/api/reenvio?cardId=${id}`);
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        elegivel?: boolean;
        nomeEmpresa?: string;
        status?: string | null;
        descricao?: string | null;
        totalDestinatarios?: number;
        destinatarios?: Destinatario[];
        ultimoEnvioEm?: string | null;
      };
      if (!response.ok) {
        setElegibilidade({ kind: "error", message: data.error ?? "Falha ao consultar elegibilidade do reenvio." });
        return;
      }
      if (!data.elegivel) {
        setElegibilidade({
          kind: "inelegivel",
          nomeEmpresa: data.nomeEmpresa ?? "-",
          status: data.status ?? null,
          descricao: data.descricao ?? null,
        });
        return;
      }
      setElegibilidade({
        kind: "elegivel",
        nomeEmpresa: data.nomeEmpresa ?? "-",
        totalDestinatarios: data.totalDestinatarios ?? 0,
        destinatarios: data.destinatarios ?? [],
        ultimoEnvioEm: data.ultimoEnvioEm ?? null,
      });
    } catch {
      setElegibilidade({ kind: "error", message: "Falha ao consultar elegibilidade do reenvio." });
    }
  }

  async function lookup(id: string) {
    if (!/^\d+$/.test(id)) {
      setError("Informe um card id numérico.");
      return;
    }
    setBusy(true);
    setError(null);
    setElegibilidade(null);
    setShowDestinatarios(false);
    try {
      const found = await fetchCardDetails(id);
      if (!found) {
        setError(`Card ${id} não encontrado no Pipefy.`);
        return;
      }
      setCard(found);
      setPhase("review");
      await consultarElegibilidade(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao buscar o card no Pipefy.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    setPodeVoltarNoHistorico(hasDashboardReturnState());
  }, []);

  // Chegando com o card id na URL (atalho do modal de detalhes), pula
  // direto para a busca em vez de esperar o usuário clicar de novo.
  useEffect(() => {
    if (initialCardId && /^\d+$/.test(initialCardId)) {
      void lookup(initialCardId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCardId]);

  function reset() {
    setPhase("input");
    setCardId("");
    setCard(null);
    setElegibilidade(null);
    setShowDestinatarios(false);
    setResultado(null);
    setError(null);
  }

  async function handleConfirm() {
    if (!card || !podeConfirmar) return;
    // Checagem+trava síncrona: se já há uma confirmação em voo, ignora o
    // segundo clique imediatamente — não espera o próximo render.
    if (confirmingRef.current) return;
    confirmingRef.current = true;
    setConfirming(true);
    setError(null);
    try {
      const response = await fetch("/api/reenvio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cardId: card.id }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
        protocolo?: string;
        solicitadoPor?: string;
        enviadosPara?: number;
        enviadoEm?: string;
        title?: string;
        cardId?: string;
      };
      if (!response.ok) {
        throw new Error(payload.error ?? "Falha ao solicitar o reenvio.");
      }
      setResultado({
        protocolo: payload.protocolo ?? null,
        solicitadoPor: payload.solicitadoPor ?? null,
        enviadosPara: payload.enviadosPara ?? 0,
        enviadoEm: payload.enviadoEm ?? new Date().toISOString(),
        title: payload.title ?? card.title,
        cardId: payload.cardId ?? card.id,
        nomeEmpresa: elegibilidade?.kind === "elegivel" ? elegibilidade.nomeEmpresa : null,
      });
      setPhase("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao solicitar o reenvio.");
    } finally {
      confirmingRef.current = false;
      setConfirming(false);
    }
  }

  async function handleDownloadRecibo() {
    if (!resultado) return;
    setDownloadingRecibo(true);
    setError(null);
    try {
      const response = await fetch("/api/reenvio/recibo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(resultado),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(payload.error ?? "Falha ao gerar o recibo em PDF.");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      const empresaSlug = slugify(resultado.nomeEmpresa);
      link.download = `recibo-reenvio-${empresaSlug ? `${empresaSlug}-` : ""}${resultado.protocolo ?? resultado.cardId}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao gerar o recibo em PDF.");
    } finally {
      setDownloadingRecibo(false);
    }
  }

  return (
    <main className="min-h-screen bg-background">
      <div className="container py-6 sm:py-8">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
          <header className="rounded-lg border border-border bg-card p-4 shadow-sm sm:px-6">
            <div className="flex items-center justify-between gap-4">
              <div className="flex min-w-0 items-center gap-4">
                <img src="/marca-principal-cor-small.png" alt="BR MED Saúde Corporativa" width={220} height={50} className="h-9 w-auto" />
                <p className=" ml-3 truncate text-lg font-semibold text-foreground">Reenvio de pesquisa</p>
              </div>
              {podeVoltarNoHistorico ? (
                <Button variant="ghost" size="sm" className="shrink-0" onClick={() => router.back()}>
                  <ArrowLeft className="h-4 w-4" />
                  Voltar
                </Button>
              ) : (
                <Button variant="ghost" size="sm" asChild className="shrink-0">
                  <Link href="/dashboard">
                    <ArrowLeft className="h-4 w-4" />
                    Voltar
                  </Link>
                </Button>
              )}
            </div>
          </header>

          <Card>
            <CardContent className="p-6 sm:p-8">
              <div className="border-b border-border pb-5">
                <StepIndicator phase={phase} />
              </div>

              <div className="mx-auto mt-6 w-full max-w-md">
                {phase === "input" ? (
                  <div className="flex flex-col items-center gap-5 text-center">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                      <Send className="h-6 w-6" />
                    </div>
                    <div>
                      <p className="text-base font-semibold">Qual pesquisa você quer reenviar?</p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Informe o card id da pesquisa no Pipefy. Nada é enviado nesta etapa: Primeiro os
                        dados são carregados para você conferir.
                      </p>
                    </div>
                    <form
                      className="w-full space-y-3 text-left"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void lookup(cardId.trim());
                      }}
                    >
                      <div className="space-y-2">
                        <Label htmlFor="card-id">ID do card da pesquisa</Label>
                        <div className="relative">
                          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                          <Input
                            id="card-id"
                            className="pl-9"
                            inputMode="numeric"
                            autoComplete="off"
                            placeholder="Ex.: 1345713701"
                            value={cardId}
                            onChange={(e) => setCardId(e.target.value.replace(/\D/g, ""))}
                            disabled={busy}
                          />
                        </div>
                      </div>
                      <Button type="submit" className="w-full" disabled={busy || cardId.length === 0}>
                        {busy ? "Buscando..." : "Buscar card"}
                      </Button>
                    </form>
                  </div>
                ) : null}

                {phase === "review" && card ? (
                  <div className="space-y-4">
                    <div className="rounded-lg border border-border p-4">
                      <div className="grid gap-4 sm:grid-cols-2">
                        <InfoRow label="Card">{card.title}</InfoRow>
                        <InfoRow label="Id">
                          <a
                            className="underline decoration-dotted underline-offset-2 transition-colors hover:text-primary"
                            href={pipefyCardUrl(card.id)}
                            target="_blank"
                            rel="noreferrer"
                            title={`Abrir card ${card.id} no Pipefy`}
                          >
                            {card.id}
                          </a>
                        </InfoRow>
                        <InfoRow label="Fase atual">{card.current_phase?.name ?? "-"}</InfoRow>
                        <InfoRow label="Última atualização">
                          {card.updated_at ? new Date(card.updated_at).toLocaleString("pt-BR") : "-"}
                        </InfoRow>
                      </div>
                    </div>

                    {!elegibilidade || elegibilidade.kind === "loading" ? (
                      <p className="rounded-md bg-muted/40 px-3 py-2.5 text-xs text-muted-foreground">
                        Consultando elegibilidade do reenvio...
                      </p>
                    ) : elegibilidade.kind === "error" ? (
                      <div className="flex items-start gap-2.5 rounded-md bg-muted/40 px-3 py-2.5">
                        <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-destructive" />
                        <p className="text-xs text-muted-foreground">{elegibilidade.message}</p>
                      </div>
                    ) : elegibilidade.kind === "inelegivel" ? (
                      <div className="flex items-start gap-2.5 rounded-md bg-muted/40 px-3 py-2.5">
                        <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-destructive" />
                        <div className="space-y-0.5 text-xs text-muted-foreground">
                          <p className="font-semibold text-foreground">
                            {elegibilidade.nomeEmpresa} não está elegível para reenvio
                          </p>
                          <p>
                            {elegibilidade.descricao ? formatSecondsInText(elegibilidade.descricao) : "Motivo não informado."}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2 rounded-md bg-muted/40 px-3 py-2.5">
                        <p className="text-xs text-muted-foreground">
                          <span className="font-semibold text-foreground">{elegibilidade.nomeEmpresa}</span> — a
                          pesquisa será reenviada a{" "}
                          <span className="font-semibold text-foreground">
                            {elegibilidade.totalDestinatarios} participante
                            {elegibilidade.totalDestinatarios === 1 ? "" : "s"}
                          </span>{" "}
                          que ainda não {elegibilidade.totalDestinatarios === 1 ? "respondeu" : "responderam"}.
                        </p>
                        {elegibilidade.ultimoEnvioEm ? (
                          <p className="text-xs text-muted-foreground">
                            Último reenvio: {new Date(elegibilidade.ultimoEnvioEm).toLocaleString("pt-BR")}
                          </p>
                        ) : null}
                        {elegibilidade.destinatarios.length > 0 ? (
                          <div>
                            <button
                              type="button"
                              onClick={() => setShowDestinatarios((open) => !open)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                            >
                              {showDestinatarios ? "Ocultar" : "Ver"} participantes
                              <ChevronDown
                                className={cn("h-3 w-3 transition-transform", showDestinatarios && "rotate-180")}
                              />
                            </button>
                            {showDestinatarios ? (
                              <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto text-xs text-muted-foreground">
                                {elegibilidade.destinatarios.map((pessoa) => (
                                  <li key={pessoa.email}>{pessoa.nome}</li>
                                ))}
                              </ul>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    )}

                    <div className="flex gap-2">
                      <Button
                        className="flex-1"
                        onClick={handleConfirm}
                        disabled={busy || confirming || !podeConfirmar}
                      >
                        {confirming ? "Enviando..." : "Confirmar reenvio"}
                      </Button>
                      <Button variant="outline" className="flex-1" onClick={reset} disabled={busy || confirming}>
                        Cancelar
                      </Button>
                    </div>
                  </div>
                ) : null}

                {phase === "done" && resultado ? (
                  <div className="flex flex-col items-center gap-4 py-4 text-center">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                      <CircleCheck className="h-6 w-6" />
                    </div>
                    <div>
                      <p className="text-base font-semibold">Reenvio disparado</p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        A pesquisa do card <span className="font-medium text-foreground">{resultado.title}</span> foi
                        reenviada para{" "}
                        <span className="font-medium text-foreground">
                          {resultado.enviadosPara} participante{resultado.enviadosPara === 1 ? "" : "s"}
                        </span>
                        .
                      </p>
                    </div>

                    <div className="w-full rounded-lg border border-border p-4 text-left">
                      <p className="text-center text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Recibo de reenvio
                      </p>
                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <InfoRow label="Protocolo">
                          {resultado.protocolo ?? "-"}
                        </InfoRow>
                        <InfoRow label="Empresa">{resultado.nomeEmpresa ?? "-"}</InfoRow>
                        <InfoRow label="Card da pesquisa">
                          <a
                            className="underline decoration-dotted underline-offset-2 transition-colors hover:text-primary"
                            href={pipefyCardUrl(resultado.cardId)}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {resultado.cardId}
                          </a>
                        </InfoRow>
                        <InfoRow label="Solicitado por">{resultado.solicitadoPor ?? "-"}</InfoRow>
                        <InfoRow label="Participantes alcançados">{resultado.enviadosPara}</InfoRow>
                        <InfoRow label="Data/hora do envio">
                          {new Date(resultado.enviadoEm).toLocaleString("pt-BR")}
                        </InfoRow>
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <Button variant="outline" onClick={handleDownloadRecibo} disabled={downloadingRecibo}>
                        <Download className="h-4 w-4" />
                        {downloadingRecibo ? "Gerando..." : "Baixar recibo (PDF)"}
                      </Button>
                      <Button variant="outline" onClick={reset}>
                        Reenviar outra pesquisa
                      </Button>
                    </div>
                  </div>
                ) : null}

                {error ? <p className="mt-4 text-center text-sm text-destructive">{error}</p> : null}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </main>
  );
}
