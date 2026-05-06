"use client";

import { Sparkles, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { Alert, AlertDescription } from "@/src/components/ui/alert";
import { Button } from "@/src/components/ui/button";
import { ChatEmptyState } from "@/src/components/chat/chat-empty-state";
import { ChatInput } from "@/src/components/chat/chat-input";
import { ChatMessage } from "@/src/components/chat/chat-message";
import {
  compactDashboardSnapshot,
  type CompactSnapshot,
} from "@/src/core/services/dashboard-snapshot-compactor.service";
import type {
  DashboardBigNumbers,
  PesquisaMetricsSnapshot,
} from "@/src/core/services/dashboard-metrics.service";
import type { DashboardRow, PesquisaSnapshotPayload } from "@/src/types/dashboard";

type Message = { role: "user" | "assistant"; content: string };

type Props = {
  open: boolean;
  onClose: () => void;
  filteredRows: DashboardRow[];
  pesquisaSnapshot: PesquisaMetricsSnapshot | null;
  bigNumbers: DashboardBigNumbers | null;
  allRows: DashboardRow[];
  pesquisaSnapshotCompleto: PesquisaSnapshotPayload | null;
  snapshotAtualizadoEm: string | null;
};

function toolHumanLabel(name: string): string {
  switch (name) {
    case "obter_resumo_geral":
      return "Lendo resumo geral do recorte...";
    case "diagnosticar_recorte":
      return "Comparando recorte filtrado com o painel inteiro...";
    case "contar_pesquisas_por_fase":
      return "Contando pesquisas por fase...";
    case "contar_demandas_por_fase":
      return "Contando demandas por fase...";
    case "agregar_demandas_por_campo":
      return "Agrupando demandas...";
    case "listar_demandas":
      return "Listando demandas...";
    case "listar_pesquisas":
      return "Listando pesquisas COPSOQ...";
    default:
      return "Consultando snapshot...";
  }
}

async function* readSseStream(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) return;
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let nlIndex = buffer.indexOf("\n\n");
    while (nlIndex !== -1) {
      const event = buffer.slice(0, nlIndex);
      buffer = buffer.slice(nlIndex + 2);
      const dataLine = event.split("\n").find((line) => line.startsWith("data: "));
      if (dataLine) yield dataLine.slice(6);
      nlIndex = buffer.indexOf("\n\n");
    }
  }
}

export function DashboardChatSheet({
  open,
  onClose,
  filteredRows,
  pesquisaSnapshot,
  bigNumbers,
  allRows,
  pesquisaSnapshotCompleto,
  snapshotAtualizadoEm,
}: Props) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [toolStatus, setToolStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, onClose]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, streaming]);

  useEffect(() => {
    if (!open) {
      abortRef.current?.abort();
      abortRef.current = null;
    }
  }, [open]);

  const sendMessage = useCallback(
    async (text: string) => {
      const userMessage: Message = { role: "user", content: text };
      const baseMessages = [...messages, userMessage];
      setMessages([...baseMessages, { role: "assistant", content: "" }]);
      setInput("");
      setStreaming(true);
      setError(null);

      const snapshot: CompactSnapshot = compactDashboardSnapshot({
        filteredRows,
        pesquisaSnapshotFiltrado: pesquisaSnapshot,
        bigNumbers,
        allRows,
        pesquisaSnapshotCompleto,
        snapshotAtualizadoEm,
      });

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const response = await fetch("/api/chat-dashboard", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messages: baseMessages, snapshot }),
          signal: controller.signal,
        });

        if (!response.ok) {
          const payload = await response.json().catch(() => ({ error: "Falha na requisição." }));
          throw new Error(payload.error ?? "Falha na requisição.");
        }

        let acc = "";
        for await (const data of readSseStream(response)) {
          if (data === "[DONE]") break;
          let parsed: { delta?: string; error?: string; tool?: string; done?: boolean };
          try {
            parsed = JSON.parse(data) as typeof parsed;
          } catch {
            continue;
          }
          if (parsed.error) throw new Error(parsed.error);
          if (parsed.tool) {
            setToolStatus(toolHumanLabel(parsed.tool));
            continue;
          }
          if (parsed.done) {
            setToolStatus(null);
            continue;
          }
          if (parsed.delta) {
            setToolStatus(null);
            acc += parsed.delta;
            setMessages((prev) => {
              const next = [...prev];
              next[next.length - 1] = { role: "assistant", content: acc };
              return next;
            });
          }
        }
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        const message = err instanceof Error ? err.message : "Falha desconhecida.";
        setError(message);
        setMessages((prev) => prev.slice(0, -1));
      } finally {
        setStreaming(false);
        setToolStatus(null);
        abortRef.current = null;
      }
    },
    [
      bigNumbers,
      filteredRows,
      messages,
      pesquisaSnapshot,
      allRows,
      pesquisaSnapshotCompleto,
      snapshotAtualizadoEm,
    ],
  );

  const handleSubmit = useCallback(() => {
    const trimmed = input.trim();
    if (!trimmed || streaming) return;
    void sendMessage(trimmed);
  }, [input, sendMessage, streaming]);

  const handleSuggestion = useCallback(
    (text: string) => {
      if (streaming) return;
      void sendMessage(text);
    },
    [sendMessage, streaming],
  );

  if (!open) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-background/40 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-label="Assistente do painel"
        className="fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-border bg-card shadow-xl sm:w-[420px]"
      >
        <header className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-semibold leading-tight">Assistente de IA </p>
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Fechar chat">
            <X className="h-4 w-4" />
          </Button>
        </header>

        <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
          {messages.length === 0 ? (
            <ChatEmptyState onPick={handleSuggestion} />
          ) : (
            messages.map((message, idx) => (
              <ChatMessage
                key={idx}
                role={message.role}
                content={message.content}
                pending={
                  streaming && idx === messages.length - 1 && message.role === "assistant" && message.content === ""
                }
              />
            ))
          )}
          {streaming && toolStatus ? (
            <div className="flex items-center gap-2 px-1 text-xs text-muted-foreground">
              <span className="inline-flex h-2 w-2 animate-pulse rounded-full bg-primary" />
              <span>{toolStatus}</span>
            </div>
          ) : null}
          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
        </div>

        <ChatInput
          value={input}
          onChange={setInput}
          onSubmit={handleSubmit}
          disabled={streaming}
          placeholder={
            filteredRows.length === 0
              ? "Sem dados no recorte atual..."
              : "Pergunte sobre o painel..."
          }
        />
      </aside>
    </>
  );
}
