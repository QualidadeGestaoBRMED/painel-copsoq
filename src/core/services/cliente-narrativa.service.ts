import type { ClienteEtapa, ClientePesquisa, ClienteQuorumGhe } from "@/src/types/cliente";

// Textos da visão geral do painel do cliente, no tom do relatório semanal
// COPSOQ: o painel não só mostra o número, diz o que ele significa e o que
// fazer com ele. Tudo derivado dos dados da pesquisa — nada escrito à mão.

export type Severidade = "critico" | "prioridade" | "atencao" | "ok";

export type Frase = { texto: string; destaque: string };

export type Reforco = {
  ghe: ClienteQuorumGhe;
  severidade: Exclude<Severidade, "ok">;
  percentual: number;
  faltam: number;
  acao: string;
  mensagem: string;
};

export type EtapaNarrada = ClienteEtapa & { descricao: string };

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR") : null);
const plural = (n: number, um: string, varios: string) => `${n.toLocaleString("pt-BR")} ${n === 1 ? um : varios}`;

// Percentual do mínimo do GHE, contando no máximo a própria meta.
export function percentualGhe(ghe: ClienteQuorumGhe) {
  return ghe.meta > 0 ? Math.round((Math.min(ghe.respostas, ghe.meta) / ghe.meta) * 100) : 100;
}

// Mesma escala do relatório semanal: ≥ 70% ritmo adequado, 40–69% precisa de reforço, < 40% crítico.
export function severidadeGhe(ghe: ClienteQuorumGhe): Severidade {
  if (ghe.atingido) return "ok";
  const percentual = percentualGhe(ghe);
  if (percentual < 40) return "critico";
  if (percentual < 70) return "prioridade";
  return "atencao";
}

const RECOMENDACAO: Record<Reforco["severidade"], { acao: string; mensagem: string }> = {
  critico: {
    acao: "Acionar a liderança imediata e reservar uma janela curta, dentro da jornada, para a resposta.",
    mensagem: "O sigilo das respostas e a importância do grupo para fechar a análise.",
  },
  prioridade: {
    acao: "Reforçar com o gestor do grupo e confirmar se todos receberam o link corretamente.",
    mensagem: "Tempo protegido durante a jornada e confidencialidade das respostas.",
  },
  atencao: {
    acao: "Manter um lembrete curto e acompanhar a reação antes de um novo disparo.",
    mensagem: "Pesquisa rápida, anônima e importante para representar a rotina do grupo.",
  },
};

const ORDEM: Record<Reforco["severidade"], number> = { critico: 0, prioridade: 1, atencao: 2 };

// Grupos que ainda seguram o quórum, do mais urgente ao menos. Só faz sentido com a coleta aberta.
export function ondeReforcar(pesquisa: ClientePesquisa, limite = 4): Reforco[] {
  if (!pesquisa.coletaAberta || !pesquisa.quorum) return [];
  return pesquisa.quorum.ghes
    .map((ghe) => ({ ghe, severidade: severidadeGhe(ghe), percentual: percentualGhe(ghe) }))
    .filter((item): item is { ghe: ClienteQuorumGhe; severidade: Reforco["severidade"]; percentual: number } =>
      item.severidade !== "ok",
    )
    .sort((a, b) => ORDEM[a.severidade] - ORDEM[b.severidade] || a.percentual - b.percentual)
    .slice(0, limite)
    .map((item) => ({
      ...item,
      faltam: Math.max(0, item.ghe.meta - item.ghe.respostas),
      ...RECOMENDACAO[item.severidade],
    }));
}

export type ReforcoAgrupado = {
  severidade: Reforco["severidade"];
  ghes: ClienteQuorumGhe[];
  faltam: number;
  acao: string;
  mensagem: string;
};

// Uma linha por nível de urgência: grupos com a mesma recomendação não se repetem
// linha a linha, que era o que a tabela fazia quando vários GHEs eram críticos.
export function reforcoPorSeveridade(pesquisa: ClientePesquisa): ReforcoAgrupado[] {
  const grupos = new Map<Reforco["severidade"], ReforcoAgrupado>();
  ondeReforcar(pesquisa, Number.POSITIVE_INFINITY).forEach((item) => {
    const atual = grupos.get(item.severidade) ?? {
      severidade: item.severidade,
      ghes: [],
      faltam: 0,
      acao: item.acao,
      mensagem: item.mensagem,
    };
    atual.ghes.push(item.ghe);
    atual.faltam += item.faltam;
    grupos.set(item.severidade, atual);
  });
  return Array.from(grupos.values()).sort((a, b) => ORDEM[a.severidade] - ORDEM[b.severidade]);
}

export function etapaAtual(pesquisa: ClientePesquisa) {
  const index = pesquisa.etapas.findIndex((etapa) => etapa.status === "atual");
  if (index >= 0) return { index, etapa: pesquisa.etapas[index] };
  if (pesquisa.status === "concluida") {
    const ultima = pesquisa.etapas.length - 1;
    return { index: ultima, etapa: pesquisa.etapas[ultima] };
  }
  return { index: -1, etapa: null };
}

// Frase-síntese: o título da visão geral. `destaque` é a parte que vai em negrito.
export function sintese(pesquisa: ClientePesquisa): Frase & { lead: string } {
  const quorum = pesquisa.quorum;
  const { etapa } = etapaAtual(pesquisa);

  if (pesquisa.status === "concluida") {
    return {
      texto: "A pesquisa foi",
      destaque: "finalizada.",
      lead: "Todas as etapas foram finalizadas. Os resultados seguem no relatório entregue pela BR MED.",
    };
  }
  if (!pesquisa.coletaAberta) {
    if (etapa?.id === "laudo") {
      return {
        texto: "A coleta foi finalizada e o",
        destaque: "relatório está em elaboração.",
        lead: "As respostas já foram analisadas. A próxima entrega é o relatório da pesquisa.",
      };
    }
    if (etapa) {
      return {
        texto: "A coleta foi finalizada e os resultados",
        destaque: "estão em análise.",
        lead: "As respostas recebidas estão sendo conferidas e analisadas por grupo.",
      };
    }
    return {
      texto: "A pesquisa ainda",
      destaque: "não foi aberta.",
      lead: "Assim que os convites forem enviados, a participação dos colaboradores aparece aqui.",
    };
  }
  if (!quorum) {
    return {
      texto: "A coleta foi aberta.",
      destaque: "Aguardando as primeiras respostas.",
      lead: "Os convites já saíram. A participação aparece aqui conforme os colaboradores respondem.",
    };
  }

  const pendentes = quorum.ghes.filter((ghe) => !ghe.atingido).length;
  if (quorum.atingido) {
    return {
      texto: "A participação mínima foi",
      destaque: "atingida em todos os grupos.",
      lead: "A pesquisa já tem respostas suficientes para a análise. Mais respostas ainda deixam o resultado mais representativo.",
    };
  }
  if (quorum.percentual >= 70) {
    return {
      texto: "A coleta está avançada. O resultado agora depende de",
      destaque: "reforço localizado.",
      lead: `A adesão geral é positiva. O ponto de atenção não é a unidade inteira: ${
        pendentes === 1 ? "é um grupo que ainda precisa" : `são ${pendentes} grupos que ainda precisam`
      } de apoio da liderança e de tempo protegido para responder.`,
    };
  }
  if (quorum.percentual >= 40) {
    return {
      texto: "A coleta está em andamento e",
      destaque: `precisa de reforço em ${plural(pendentes, "grupo", "grupos")}.`,
      lead: "Parte dos grupos já avançou. Concentrar a comunicação onde há menor tração é o que destrava o quórum.",
    };
  }
  return {
    texto: "A adesão ainda está baixa:",
    destaque: `${plural(pendentes, "grupo precisa", "grupos precisam")} de mobilização.`,
    lead: "Vale envolver as lideranças e reforçar a mensagem de confidencialidade, que é o que mais pesa na decisão de responder.",
  };
}

// Recado em uma frase, abaixo da síntese. Só existe quando há algo a fazer.
export function emUmaFrase(pesquisa: ClientePesquisa): string | null {
  const reforcos = ondeReforcar(pesquisa, 2);
  if (reforcos.length === 0) return null;
  const grupos = reforcos.map((item) => item.ghe.nome).join(" e ");
  return `Concentre a comunicação em ${grupos} e acompanhe a reação nos próximos dias.`;
}

export function proximaAcao(pesquisa: ClientePesquisa): Frase {
  const quorum = pesquisa.quorum;
  if (pesquisa.status === "concluida") {
    return { texto: "Pesquisa finalizada.", destaque: "Nenhuma ação pendente do seu lado." };
  }
  if (!pesquisa.coletaAberta) {
    return {
      texto: "A equipe BR MED está trabalhando nos resultados.",
      destaque: "Nenhuma ação é necessária do seu lado neste momento.",
    };
  }
  if (!quorum) {
    return {
      texto: "Divulgue a pesquisa internamente e reforce que as respostas são",
      destaque: "anônimas e confidenciais.",
    };
  }
  if (quorum.atingido) {
    return {
      texto: "A participação mínima foi atingida.",
      destaque: "Ainda vale incentivar quem não respondeu: mais respostas, análise mais representativa.",
    };
  }
  const faltam = Math.max(0, quorum.respostasNecessarias - quorum.respostasConsideradas);
  return {
    texto: `Faltam ${plural(faltam, "resposta", "respostas")} para fechar o quórum. Combine`,
    destaque: "um responsável por grupo em atenção e uma janela curta de resposta dentro da jornada.",
  };
}

const DESCRICOES: Record<string, Record<ClienteEtapa["status"], (etapa: ClienteEtapa) => string>> = {
  "em-pesquisa": {
    concluida: (e) => (fmt(e.fim) ? `Coleta finalizada em ${fmt(e.fim)}.` : "Coleta finalizada."),
    atual: (e) => (fmt(e.inicio) ? `Colaboradores respondendo desde ${fmt(e.inicio)}.` : "Colaboradores respondendo."),
    pendente: () => "Envio dos convites e abertura da coleta.",
  },
  conferencia: {
    concluida: () => "Respostas conferidas.",
    atual: () => "Conferência das respostas recebidas.",
    pendente: () => "Conferência da base de respostas.",
  },
  analise: {
    concluida: (e) => (fmt(e.fim) ? `Resultados analisados até ${fmt(e.fim)}.` : "Resultados analisados."),
    atual: (e) => (fmt(e.inicio) ? `Análise por grupo em andamento desde ${fmt(e.inicio)}.` : "Análise por grupo em andamento."),
    pendente: () => "Análise dos resultados por grupo.",
  },
  relatorio: {
    concluida: () => "Relatório elaborado.",
    atual: (e) => (fmt(e.inicio) ? `Relatório em elaboração desde ${fmt(e.inicio)}.` : "Relatório em elaboração."),
    pendente: () => "Elaboração do relatório da pesquisa.",
  },
  finalizado: {
    concluida: (e) => (fmt(e.inicio) ? `Pesquisa finalizada em ${fmt(e.inicio)}.` : "Pesquisa finalizada."),
    atual: () => "Encerramento da pesquisa.",
    pendente: () => "Entrega dos resultados e encerramento.",
  },
};

export function etapasNarradas(pesquisa: ClientePesquisa): EtapaNarrada[] {
  return pesquisa.etapas.map((etapa) => ({
    ...etapa,
    descricao: DESCRICOES[etapa.id]?.[etapa.status](etapa) ?? "",
  }));
}

export function proximaVirada(pesquisa: ClientePesquisa): string {
  if (pesquisa.status === "concluida") return "Todas as etapas foram finalizadas.";
  if (pesquisa.coletaAberta) {
    return pesquisa.quorum?.atingido
      ? "Com o mínimo atingido, a coleta pode ser encerrada e a análise começa."
      : "A próxima virada é o fechamento do quórum, que depende da reação dos grupos em atenção.";
  }
  return "A próxima entrega é o relatório da pesquisa.";
}
