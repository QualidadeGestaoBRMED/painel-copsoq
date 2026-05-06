import type {
  CompactDemand,
  CompactPesquisa,
  CompactSnapshot,
} from "@/src/core/services/dashboard-snapshot-compactor.service";

// ============================================================================
// Filosofia: três tools genéricas que dão autonomia ao LLM para responder
// qualquer pergunta analítica sobre o snapshot, sem precisar criar tool nova
// para cada caso.
//   1. obter_resumo_geral — totais e bigNumbers já agregados
//   2. diagnosticar_recorte — compara filtrado vs painel inteiro
//   3. consultar — filtros + group by + aggregate + order by + limit (estilo SQL)
// ============================================================================

function norm(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

// Operadores suportados em filtros. LLM pode usar valor direto (=== eq normalizado)
// ou um objeto com $eq/$ne/$contains/$gt/$gte/$lt/$lte/$in/$exists/$regex.
type FilterOp = {
  $eq?: unknown;
  $ne?: unknown;
  $contains?: string;
  $gt?: number | string;
  $gte?: number | string;
  $lt?: number | string;
  $lte?: number | string;
  $in?: unknown[];
  $nin?: unknown[];
  $exists?: boolean;
  $regex?: string;
};

type Filters = Record<string, unknown | FilterOp>;

type AggregateSpec = {
  op: "count" | "sum" | "avg" | "min" | "max";
  campo?: string;
};

type ConsultaParams = {
  origem: "demandas" | "pesquisas";
  filtros?: Filters;
  agruparPor?: string | string[];
  agregar?: Record<string, AggregateSpec>;
  ordenarPor?: Array<{ campo: string; direcao?: "asc" | "desc" }>;
  limit?: number;
  projecao?: string[];
};

type Item = CompactDemand | CompactPesquisa;

function getField(item: Record<string, unknown>, campo: string): unknown {
  // Suporta paths simples; campos hoje são todos top-level mas deixamos flexível.
  return campo.split(".").reduce<unknown>((acc, key) => {
    if (acc === null || acc === undefined) return undefined;
    return (acc as Record<string, unknown>)[key];
  }, item);
}

function isFilterOp(value: unknown): value is FilterOp {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const keys = Object.keys(value as Record<string, unknown>);
  return keys.length > 0 && keys.every((k) => k.startsWith("$"));
}

function compareEq(actual: unknown, expected: unknown): boolean {
  if (actual === expected) return true;
  if (actual === null || actual === undefined) return expected === null || expected === undefined;
  if (typeof actual === "string" && typeof expected === "string") {
    return norm(actual) === norm(expected);
  }
  return false;
}

function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  // Datas ISO: convertem para timestamp para comparações.
  if (value instanceof Date) return value.getTime();
  return null;
}

function applyFilterOp(actual: unknown, op: FilterOp): boolean {
  if (op.$exists !== undefined) {
    const exists = actual !== null && actual !== undefined && actual !== "";
    if (op.$exists !== exists) return false;
  }
  if (op.$eq !== undefined && !compareEq(actual, op.$eq)) return false;
  if (op.$ne !== undefined && compareEq(actual, op.$ne)) return false;
  if (op.$contains !== undefined) {
    if (!norm(actual).includes(norm(op.$contains))) return false;
  }
  if (op.$in !== undefined) {
    if (!Array.isArray(op.$in) || !op.$in.some((v) => compareEq(actual, v))) return false;
  }
  if (op.$nin !== undefined) {
    if (Array.isArray(op.$nin) && op.$nin.some((v) => compareEq(actual, v))) return false;
  }
  if (op.$gt !== undefined || op.$gte !== undefined || op.$lt !== undefined || op.$lte !== undefined) {
    const a = asNumber(actual);
    if (a === null) {
      // Tenta comparar como data ISO.
      const aDate = typeof actual === "string" ? Date.parse(actual) : NaN;
      if (Number.isNaN(aDate)) return false;
      const bound = (raw: unknown) => {
        if (typeof raw === "number") return raw;
        if (typeof raw === "string") {
          const parsed = Date.parse(raw);
          return Number.isNaN(parsed) ? null : parsed;
        }
        return null;
      };
      if (op.$gt !== undefined) {
        const b = bound(op.$gt);
        if (b === null || aDate <= b) return false;
      }
      if (op.$gte !== undefined) {
        const b = bound(op.$gte);
        if (b === null || aDate < b) return false;
      }
      if (op.$lt !== undefined) {
        const b = bound(op.$lt);
        if (b === null || aDate >= b) return false;
      }
      if (op.$lte !== undefined) {
        const b = bound(op.$lte);
        if (b === null || aDate > b) return false;
      }
    } else {
      if (op.$gt !== undefined && !(a > Number(op.$gt))) return false;
      if (op.$gte !== undefined && !(a >= Number(op.$gte))) return false;
      if (op.$lt !== undefined && !(a < Number(op.$lt))) return false;
      if (op.$lte !== undefined && !(a <= Number(op.$lte))) return false;
    }
  }
  if (op.$regex !== undefined) {
    try {
      const re = new RegExp(op.$regex, "i");
      if (typeof actual !== "string" || !re.test(actual)) return false;
    } catch {
      return false;
    }
  }
  return true;
}

function matchesFilters(item: Item, filters: Filters | undefined): boolean {
  if (!filters) return true;
  const obj = item as unknown as Record<string, unknown>;
  for (const [campo, expected] of Object.entries(filters)) {
    const actual = getField(obj, campo);
    if (isFilterOp(expected)) {
      if (!applyFilterOp(actual, expected)) return false;
    } else {
      if (!compareEq(actual, expected)) return false;
    }
  }
  return true;
}

function groupKey(item: Record<string, unknown>, campos: string[]): { key: string; partes: Record<string, unknown> } {
  const partes: Record<string, unknown> = {};
  const keyParts: string[] = [];
  for (const campo of campos) {
    const value = getField(item, campo);
    partes[campo] = value === undefined ? null : value;
    keyParts.push(value === null || value === undefined || value === "" ? "(sem valor)" : String(value));
  }
  return { key: keyParts.join(" || "), partes };
}

function aggregateGroup(items: Item[], spec: Record<string, AggregateSpec>): Record<string, number | null> {
  const out: Record<string, number | null> = {};
  for (const [alias, agg] of Object.entries(spec)) {
    if (agg.op === "count") {
      out[alias] = items.length;
      continue;
    }
    if (!agg.campo) {
      out[alias] = null;
      continue;
    }
    const numericValues = items
      .map((item) => asNumber(getField(item as unknown as Record<string, unknown>, agg.campo!)))
      .filter((v): v is number => v !== null);
    if (!numericValues.length) {
      out[alias] = null;
      continue;
    }
    if (agg.op === "sum") out[alias] = numericValues.reduce((a, b) => a + b, 0);
    else if (agg.op === "avg")
      out[alias] = Math.round((numericValues.reduce((a, b) => a + b, 0) / numericValues.length) * 100) / 100;
    else if (agg.op === "min") out[alias] = Math.min(...numericValues);
    else if (agg.op === "max") out[alias] = Math.max(...numericValues);
  }
  return out;
}

function projectItem(item: Item, projecao?: string[]): Record<string, unknown> {
  if (!projecao || projecao.length === 0) return item as unknown as Record<string, unknown>;
  const obj = item as unknown as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const campo of projecao) out[campo] = getField(obj, campo);
  return out;
}

function executeConsulta(params: ConsultaParams, snapshot: CompactSnapshot) {
  const source: Item[] =
    params.origem === "pesquisas" ? snapshot.pesquisas : snapshot.demandas;
  const filtered = source.filter((item) => matchesFilters(item, params.filtros));
  const limit = clampLimit(params.limit, 50, 200);

  const agruparPor = params.agruparPor
    ? Array.isArray(params.agruparPor)
      ? params.agruparPor
      : [params.agruparPor]
    : null;

  if (agruparPor && agruparPor.length > 0) {
    const groups = new Map<string, { partes: Record<string, unknown>; itens: Item[] }>();
    for (const item of filtered) {
      const { key, partes } = groupKey(item as unknown as Record<string, unknown>, agruparPor);
      let bucket = groups.get(key);
      if (!bucket) {
        bucket = { partes, itens: [] };
        groups.set(key, bucket);
      }
      bucket.itens.push(item);
    }
    let resultado = Array.from(groups.values()).map((g) => ({
      ...g.partes,
      ...(params.agregar ? aggregateGroup(g.itens, params.agregar) : { count: g.itens.length }),
    }));

    if (params.ordenarPor && params.ordenarPor.length > 0) {
      resultado = sortRecords(resultado, params.ordenarPor);
    } else {
      // Default: ordenar por count desc se houver count.
      resultado.sort((a, b) => Number(b.count ?? 0) - Number(a.count ?? 0));
    }

    return {
      origem: params.origem,
      totalAntesDeAgrupar: filtered.length,
      totalGrupos: resultado.length,
      retornado: Math.min(resultado.length, limit),
      grupos: resultado.slice(0, limit),
    };
  }

  // Sem groupBy: lista de itens
  let resultadoItens = [...filtered];
  if (params.ordenarPor && params.ordenarPor.length > 0) {
    resultadoItens = sortRecords(
      resultadoItens as unknown as Array<Record<string, unknown>>,
      params.ordenarPor,
    ) as unknown as Item[];
  }
  // Se há agregação sem groupBy, faz agregação global única.
  if (params.agregar && Object.keys(params.agregar).length > 0) {
    const agg = aggregateGroup(filtered, params.agregar);
    return {
      origem: params.origem,
      total: filtered.length,
      agregacaoGlobal: agg,
    };
  }

  return {
    origem: params.origem,
    total: filtered.length,
    retornado: Math.min(filtered.length, limit),
    itens: resultadoItens.slice(0, limit).map((item) => projectItem(item, params.projecao)),
  };
}

function sortRecords(
  records: Array<Record<string, unknown>>,
  ordenarPor: Array<{ campo: string; direcao?: "asc" | "desc" }>,
): Array<Record<string, unknown>> {
  return [...records].sort((a, b) => {
    for (const { campo, direcao } of ordenarPor) {
      const dir = direcao === "asc" ? 1 : -1;
      const av = getField(a, campo);
      const bv = getField(b, campo);
      const an = asNumber(av);
      const bn = asNumber(bv);
      if (an !== null && bn !== null) {
        if (an !== bn) return (an - bn) * dir;
        continue;
      }
      const as = av === null || av === undefined ? "" : String(av);
      const bs = bv === null || bv === undefined ? "" : String(bv);
      const cmp = as.localeCompare(bs);
      if (cmp !== 0) return cmp * dir;
    }
    return 0;
  });
}

function clampLimit(value: unknown, fallback = 50, max = 200): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.max(1, Math.min(Math.floor(value), max));
}

// ============================================================================
// DEFINIÇÕES OPENAI TOOLS
// ============================================================================

export const CHAT_TOOLS = [
  {
    type: "function" as const,
    function: {
      name: "obter_resumo_geral",
      description:
        "Retorna totalizadores prontos do recorte filtrado e do painel inteiro: bigNumbers (qtdPesquisasAtivas, qtdLaudosEmElaboracao, quorumPercent, volumeTipoDemanda...), totaisDoPainel (distribuição por fase global) e contagens. Use no início de perguntas amplas ou para sanity check antes de consultas detalhadas.",
      parameters: { type: "object", properties: {}, additionalProperties: false },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "diagnosticar_recorte",
      description:
        "Compara o recorte FILTRADO (o que o usuário vê) com os totais SEM filtros. Use SEMPRE que uma contagem retornar 0 ou um valor inesperadamente baixo — a resposta indica se o problema é filtro aplicado, snapshot desatualizado, ou se o valor é mesmo zero.",
      parameters: { type: "object", properties: {}, additionalProperties: false },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "consultar",
      description: `Consulta genérica sobre o snapshot — equivalente a SQL: filtros + group by + aggregate + order by + limit + projeção. Use para QUALQUER pergunta analítica. Exemplos:

1. Contar cards COPSOQ por fase:
   { "origem": "pesquisas", "agruparPor": "faseAtual" }

2. Empresas com mais demandas travadas (top 10):
   { "origem": "demandas", "filtros": { "situacao": "TRAVADO" }, "agruparPor": "empresa", "limit": 10 }

3. Aging médio por squad em demandas AEP:
   { "origem": "demandas", "filtros": { "tipoDemanda": "AEP" }, "agruparPor": "squad", "agregar": { "agingMedio": { "op": "avg", "campo": "agingDias" } }, "ordenarPor": [{ "campo": "agingMedio", "direcao": "desc" }] }

4. Cards COPSOQ em Laudo com tempo > 5 dias úteis:
   { "origem": "pesquisas", "filtros": { "faseAtual": { "$contains": "laudo" }, "tempoNaFaseAtualDias": { "$gt": 5 } } }

5. Listar demandas em atraso ordenadas por aging:
   { "origem": "demandas", "filtros": { "statusPrazo": "Atraso" }, "ordenarPor": [{ "campo": "agingDias", "direcao": "desc" }], "projecao": ["empresa", "tipoDemanda", "faseAtual", "agingDias", "pipefyUrl"], "limit": 20 }

CAMPOS DISPONÍVEIS em demandas: id, empresa, grupoEmpresa, tier, squad, etiqueta, tipoDemanda (AEP/AET/RDT/MAPEAMENTO PSIC./OUTROS), servico, faseAtual, agingDias, leadTimeTotalDias, visitaObrigatoria, visitaRealizada, diaVisitaPlanejada, dataVisitaRealizada, quorumAtingido, laudoEmitido, dataSolicitacao, dataInicioFluxo, dataApresentacao, dataFinalizacaoCliente, entregaPrevistaAep, aepAtrasado, statusPrazo (No prazo/Atraso), situacao (SAUDAVEL/TRAVADO), statusSaude, responsavelElaboracao, gestorConta, pipefyUrl.

CAMPOS DISPONÍVEIS em pesquisas: id, empresa, grupoEmpresa, tier, squad, tipo (AEP/AET/PSICOSSOCIAL), faseAtual, isColetaAtiva, isLaudoEmElaboracao, quorumAtingido, tempoNaFaseAtualDias, tmLaudoCopsoqDias, responsavelElaboracao, gestorConta, pipefyUrl.

OPERADORES de filtro: valor direto (compara igualdade case-insensitive sem acento), ou objeto com $eq, $ne, $contains, $gt, $gte, $lt, $lte, $in, $nin, $exists, $regex.

AGREGAÇÕES: count (sem campo), sum, avg, min, max (todos com campo numérico).`,
      parameters: {
        type: "object",
        properties: {
          origem: { type: "string", enum: ["demandas", "pesquisas"] },
          filtros: {
            type: "object",
            description:
              "Mapa campo → valor ou operador. Valor direto = igualdade case-insensitive. Operador = objeto com $eq/$ne/$contains/$gt/$gte/$lt/$lte/$in/$nin/$exists/$regex.",
            additionalProperties: true,
          },
          agruparPor: {
            description: "Campo (string) ou lista de campos (string[]) para agrupar.",
            anyOf: [
              { type: "string" },
              { type: "array", items: { type: "string" } },
            ],
          },
          agregar: {
            type: "object",
            description:
              "Mapa alias → { op: count|sum|avg|min|max, campo? }. Sem groupBy retorna agregação global única; com groupBy aplica por grupo.",
            additionalProperties: {
              type: "object",
              properties: {
                op: { type: "string", enum: ["count", "sum", "avg", "min", "max"] },
                campo: { type: "string" },
              },
              required: ["op"],
              additionalProperties: false,
            },
          },
          ordenarPor: {
            type: "array",
            items: {
              type: "object",
              properties: {
                campo: { type: "string" },
                direcao: { type: "string", enum: ["asc", "desc"] },
              },
              required: ["campo"],
              additionalProperties: false,
            },
          },
          limit: { type: "number", description: "Default 50, máximo 200." },
          projecao: {
            type: "array",
            items: { type: "string" },
            description: "Lista de campos a retornar (apenas em modo lista, sem groupBy).",
          },
        },
        required: ["origem"],
        additionalProperties: false,
      },
    },
  },
];

// ============================================================================
// EXECUTOR
// ============================================================================

type ToolResult = unknown;

export function executeChatTool(
  name: string,
  args: Record<string, unknown>,
  snapshot: CompactSnapshot,
): ToolResult {
  switch (name) {
    case "obter_resumo_geral":
      return {
        resumoFiltro: snapshot.resumoFiltro,
        bigNumbers: snapshot.bigNumbers,
        totalDemandasNoRecorte: snapshot.demandas.length,
        totalPesquisasNoRecorte: snapshot.pesquisas.length,
        totaisDoPainel: snapshot.totaisDoPainel,
      };

    case "diagnosticar_recorte": {
      const demandasFiltradas = snapshot.demandas.length;
      const pesquisasFiltradas = snapshot.pesquisas.length;
      const totais = snapshot.totaisDoPainel;
      const diferenca = {
        demandasOcultas: Math.max(0, totais.demandasTotal - demandasFiltradas),
        pesquisasOcultas: Math.max(0, totais.pesquisasTotal - pesquisasFiltradas),
      };
      const possivelDesatualizacao =
        totais.snapshotIdadeMinutos !== null && totais.snapshotIdadeMinutos > 30;
      return {
        recorteFiltrado: { demandas: demandasFiltradas, pesquisas: pesquisasFiltradas },
        painelInteiro: totais,
        diferenca,
        snapshotIdadeMinutos: totais.snapshotIdadeMinutos,
        possivelDesatualizacao,
        observacao:
          "Se um valor que você esperava ver não aparece no recorte filtrado mas aparece em painelInteiro.demandasPorFase ou pesquisasPorFase, sugira ao usuário ajustar os filtros. Se nem o painelInteiro tem o valor e o snapshot tem mais de 30 minutos, sugira aguardar a próxima sincronização ou recarregar o painel — o assistente NÃO consulta o Pipefy em tempo real, apenas o snapshot já carregado.",
      };
    }

    case "consultar": {
      try {
        return executeConsulta(args as unknown as ConsultaParams, snapshot);
      } catch (error) {
        return {
          error: error instanceof Error ? error.message : "Falha ao executar consulta.",
          dica: "Verifique campos disponíveis. Ver descrição da tool para a lista completa.",
        };
      }
    }

    default:
      return { error: `Tool desconhecida: ${name}` };
  }
}
