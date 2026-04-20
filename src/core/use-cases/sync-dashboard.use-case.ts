import {
  DOC_TYPE_FIELD,
  DOC_TYPE_VALUE,
  PHASE_IDS,
} from "@/src/core/constants/pipefy.constants";
import {
  fetchAllCardsByPhase,
  fetchCardDetails,
  healthCheck,
} from "@/src/core/repositories/pipefy.repository";
import { buildDashboardRow, normalize } from "@/src/core/services/pipefy-row.service";
import { parseFields } from "@/src/core/utils/field.utils";
import type { DashboardRow } from "@/src/types/dashboard";

type SyncTotals = { scanned: number; filtered: number; detailed: number };

type SyncDashboardParams = {
  onConnection: (status: "connected" | "degraded" | "error", message: string) => void;
  onTotals: (totals: SyncTotals) => void;
  onRow: (row: DashboardRow) => void;
  onCardError: (cardId: string, message: string) => void;
  shouldStop?: () => boolean;
};

export async function syncDashboardUseCase(params: SyncDashboardParams) {
  const { onConnection, onTotals, onRow, onCardError, shouldStop } = params;

  onConnection("degraded", "Conectando ao Pipefy...");
  await healthCheck();
  if (shouldStop?.()) return;
  onConnection("connected", "API Pipefy conectada");

  const phaseBatches = await Promise.all(PHASE_IDS.map((id) => fetchAllCardsByPhase(id)));
  if (shouldStop?.()) return;

  const scannedCards = phaseBatches.flat();
  const nr1Cards = scannedCards.filter((card) => {
    const map = parseFields(card.fields || []);
    return normalize(map[DOC_TYPE_FIELD]) === DOC_TYPE_VALUE;
  });
  onTotals({ scanned: scannedCards.length, filtered: nr1Cards.length, detailed: 0 });

  let detailedCount = 0;
  const concurrency = 4;
  let pointer = 0;

  async function worker() {
    while (pointer < nr1Cards.length) {
      if (shouldStop?.()) return;
      const current = nr1Cards[pointer];
      pointer += 1;
      try {
        const details = await fetchCardDetails(current.id);
        if (shouldStop?.()) return;
        const row = buildDashboardRow(current, details);
        onRow(row);
        detailedCount += 1;
        onTotals({ scanned: scannedCards.length, filtered: nr1Cards.length, detailed: detailedCount });
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "Erro temporário ao carregar o card. Tente novamente em instantes.";
        onCardError(current.id, message);
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, nr1Cards.length) }, () => worker()));
  if (shouldStop?.()) return;
  onConnection("connected", "Atualização concluída");
}

