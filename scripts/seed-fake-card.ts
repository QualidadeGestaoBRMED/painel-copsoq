// Injeta no snapshot do painel uma linha de pesquisa que não existe no Pipefy,
// para testar o reenvio e o CRUD de participantes contra uma avaliação que só
// existe no banco da API COPSOQ.
//
// ⚠️  FERRAMENTA DE DESENVOLVIMENTO. Escreve no banco apontado por DATABASE_URL,
// que é o mesmo snapshot que todo mundo do painel lê. Sem `--yes` não grava nada,
// só descreve o que faria — e imprime o host de destino, porque um .env aponta
// para produção com a mesma facilidade que para dev.
//
// Uso:
//   npm run seed:card -- --card-id=1427337170
//   npm run seed:card -- --card-id=1427337170 --empresa="ACME Teste" --yes
//   npm run seed:card -- --card-id=1427337170 --remove --yes
//
// O que ele cria é o par mínimo que o modal precisa: uma linha em `rows` e um
// item em `pesquisaSnapshot.items` cujo `parentIds` aponta para ela — é esse
// vínculo (não o Pipefy) que faz `buildNr1FlowTree` pendurar o card COPSOQ na
// demanda e o menu de ações ("...") aparecer na fase "Pesquisa NR 01".
//
// O próximo `npm run sync` apaga a linha: o sync reescreve o snapshot inteiro a
// partir do Pipefy, e lá esse card não existe. Rode de novo depois, ou use
// `--remove` para limpar antes.
//
// Roda sob `tsx --conditions=react-server` para o `server-only` resolver vazio.

import { readDashboardCache, writeDashboardCache } from "@/src/data/dashboard-cache.data";
import type { DashboardRow, PesquisaSnapshotItem, PesquisaTipo } from "@/src/types/dashboard";

// Só estes três tipos de demanda carregam COPSOQ no modal (DEMANDS_WITH_COPSOQ
// em nr1-flow.service.ts). Semear qualquer outro monta a linha e não mostra
// o menu — o roadmap de RDT/PGR nem tem a macrofase da pesquisa.
const TIPO_TO_DEMANDA = {
  AEP: "AEP",
  AET: "AET",
  PSICOSSOCIAL: "MAPEAMENTO PSIC.",
} as const satisfies Record<PesquisaTipo, DashboardRow["tipoDemanda"]>;

// Fase do card COPSOQ que casa com a sub-etapa "Em Pesquisa" e deixa a pesquisa
// como a etapa corrente do roadmap — é o estado em que reenvio e cadastro de
// participante fazem sentido.
const FASE_COPSOQ = "Em Pesquisa";

type Args = {
  cardId: string;
  empresa: string | null;
  tipo: PesquisaTipo;
  remove: boolean;
  confirmado: boolean;
};

function parseArgs(argv: string[]): Args {
  const flags = new Map<string, string>();
  for (const arg of argv) {
    const match = /^--([a-z-]+)(?:=(.*))?$/.exec(arg);
    if (!match) continue;
    flags.set(match[1]!, match[2] ?? "true");
  }

  const cardId = (flags.get("card-id") ?? "").trim();
  if (!/^\d+$/.test(cardId)) {
    throw new Error("informe --card-id=<numérico> (o id da avaliação na API COPSOQ)");
  }

  const tipo = (flags.get("tipo") ?? "AEP").toUpperCase();
  if (!(tipo in TIPO_TO_DEMANDA)) {
    throw new Error(`--tipo inválido: ${tipo}. Use ${Object.keys(TIPO_TO_DEMANDA).join(", ")}.`);
  }

  return {
    cardId,
    empresa: flags.get("empresa")?.trim() || null,
    tipo: tipo as PesquisaTipo,
    remove: flags.has("remove"),
    confirmado: flags.has("yes"),
  };
}

// Host sem credencial: o suficiente para o operador reconhecer se está apontando
// para o banco que ele acha que está.
function destinoLegivel() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL || "";
  try {
    const parsed = new URL(url);
    return `${parsed.hostname}${parsed.pathname}`;
  } catch {
    return "(DATABASE_URL ilegível)";
  }
}

// A linha é clonada de uma real em vez de escrita de zero: DashboardRow tem umas
// sessenta chaves (marcos, tempos médios, status operacional) que o painel lê
// para montar tabela, KPIs e modal, e um objeto montado à mão nasce faltando
// campo e quebrando tela por tela. Preferimos um modelo do mesmo tipo de
// demanda, para os tempos e a jornada já fazerem sentido.
function escolherModelo(rows: DashboardRow[], demanda: DashboardRow["tipoDemanda"]) {
  const modelo = rows.find((row) => row.tipoDemanda === demanda) ?? rows[0];
  if (!modelo) {
    throw new Error(
      "o snapshot está vazio: não há linha para clonar. Rode `npm run sync` (ou abra o painel) antes de semear.",
    );
  }
  return modelo;
}

function montarLinha({
  modelo,
  rowId,
  cardId,
  empresa,
  demanda,
}: {
  modelo: DashboardRow;
  rowId: string;
  cardId: string;
  empresa: string;
  demanda: DashboardRow["tipoDemanda"];
}): DashboardRow {
  return {
    ...modelo,
    id: rowId,
    // Os ids de card também são falsos, e de propósito: um id real aqui faria o
    // link "Card:" do modal abrir o card de outra empresa no Pipefy.
    rootCardId: rowId,
    executionCardId: rowId,
    empresa,
    grupoEmpresa: null,
    etiqueta: "SEED DEV",
    tipoDemanda: demanda,
    serviceDemandTypes: [demanda],
    faseAtual: "Em Pesquisa (Segurança do Trabalho)",
    statusCopsoq: FASE_COPSOQ,
    // O vínculo por id cobre o caso de o `tipo` do item não mapear para a mesma
    // demanda: `demandCopsoq` aceita os dois caminhos.
    relatedCopsoqCardIds: [cardId],
    relationSource: "pipefy-relation",
    quorumAtingido: false,
  };
}

function montarItemPesquisa({
  cardId,
  rowId,
  empresa,
  tipo,
  modelo,
}: {
  cardId: string;
  rowId: string;
  empresa: string;
  tipo: PesquisaTipo;
  modelo: DashboardRow;
}): PesquisaSnapshotItem {
  return {
    id: cardId,
    parentIds: [rowId],
    isAtiva: true,
    isColetaAtiva: true,
    isEmAndamento: true,
    isLaudoEmElaboracao: false,
    tipo,
    faseAtual: FASE_COPSOQ,
    quorumAtingido: false,
    // Sem quórum injetado: o painel busca o número ao vivo na API COPSOQ pelo
    // cardId, que é justamente o que se quer exercitar.
    quorumData: null,
    empresa,
    tier: modelo.tier,
    squad: modelo.squad,
    grupoEmpresa: null,
    responsavelElaboracao: modelo.responsavelElaboracao,
    gestorConta: modelo.gestorConta,
    linkedParentId: rowId,
    tmLaudoCopsoqDias: null,
    tempoNaFaseAtualDias: 3,
    phasesHistory: [],
  };
}

async function main() {
  // Local carrega o .env (o Next faz sozinho, o tsx não).
  try {
    process.loadEnvFile();
  } catch {
    /* sem .env: usa o ambiente já presente */
  }

  if (!process.env.DATABASE_URL && !process.env.POSTGRES_URL) {
    throw new Error("DATABASE_URL (ou POSTGRES_URL) ausente no ambiente.");
  }

  const args = parseArgs(process.argv.slice(2));
  const demanda = TIPO_TO_DEMANDA[args.tipo];
  const rowId = `seed-${args.cardId}`;

  const cache = await readDashboardCache();
  if (!cache) {
    throw new Error(
      "não há snapshot no banco. Abra o painel (ou rode `npm run sync`) para existir uma fotografia onde semear.",
    );
  }

  // Semear duas vezes o mesmo card não pode duplicar a linha: tirar antes de
  // colocar deixa a operação idempotente e é o mesmo caminho do --remove.
  const rows = cache.rows.filter((row) => row.id !== rowId);
  const itensAtuais = cache.pesquisaSnapshot?.items ?? [];
  const itens = itensAtuais.filter((item) => !(item.id === args.cardId && item.parentIds.includes(rowId)));
  const jaExistia = rows.length !== cache.rows.length || itens.length !== itensAtuais.length;

  if (args.remove) {
    if (!jaExistia) {
      console.log(`[seed-fake-card] nada a remover: não há linha semeada para o card ${args.cardId}.`);
      return;
    }
    console.log(`[seed-fake-card] remover linha ${rowId} e o item de pesquisa ${args.cardId} de ${destinoLegivel()}`);
    if (!args.confirmado) {
      console.log("[seed-fake-card] ensaio: nada foi gravado. Repita com --yes para valer.");
      return;
    }
    await writeDashboardCache({
      rows,
      totals: cache.totals,
      pesquisaSnapshot: cache.pesquisaSnapshot ? { ...cache.pesquisaSnapshot, items: itens } : null,
    });
    console.log("[seed-fake-card] removido.");
    return;
  }

  const modelo = escolherModelo(rows, demanda);
  const empresa = args.empresa ?? `ZZ TESTE ${args.cardId}`;
  const linha = montarLinha({ modelo, rowId, cardId: args.cardId, empresa, demanda });
  const item = montarItemPesquisa({ cardId: args.cardId, rowId, empresa, tipo: args.tipo, modelo });

  console.log(
    [
      `[seed-fake-card] destino: ${destinoLegivel()}`,
      `[seed-fake-card] ${jaExistia ? "substituir" : "criar"} empresa="${empresa}" demanda=${demanda}`,
      `[seed-fake-card]   linha ${rowId} (clonada de ${modelo.id} / ${modelo.empresa})`,
      `[seed-fake-card]   pesquisa ${args.cardId} fase="${FASE_COPSOQ}"`,
    ].join("\n"),
  );

  if (!args.confirmado) {
    console.log("[seed-fake-card] ensaio: nada foi gravado. Repita com --yes para valer.");
    return;
  }

  // `pesquisaSnapshot` precisa existir com status: o payload servido é remontado
  // das tabelas concretas e descarta os itens quando não há status gravado.
  await writeDashboardCache({
    rows: [...rows, linha],
    totals: cache.totals,
    pesquisaSnapshot: {
      status: cache.pesquisaSnapshot?.status ?? "ready",
      tmLaudoCopsoqDias: cache.pesquisaSnapshot?.tmLaudoCopsoqDias ?? null,
      items: [...itens, item],
    },
  });

  console.log(
    [
      "[seed-fake-card] gravado. Recarregue o painel (o dashboard lê o snapshot, não o Pipefy).",
      `[seed-fake-card] atalhos: /participantes?cardId=${args.cardId} · /reenvio?cardId=${args.cardId}`,
      "[seed-fake-card] o disparo do reenvio ainda exige o card no Pipefy (POST /api/reenvio).",
    ].join("\n"),
  );
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(`[seed-fake-card] ${error instanceof Error ? error.message : error}`);
    process.exit(1);
  });
