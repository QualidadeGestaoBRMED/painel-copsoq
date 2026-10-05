"use client";

import { Contagem, useEntrada } from "@/src/components/cliente/cliente-motion";
import { PesquisaEvolucao, temEvolucao } from "@/src/components/cliente/cliente-pesquisa-evolucao";
import {
  emUmaFrase,
  etapaAtual,
  etapasNarradas,
  ondeReforcar,
  percentualGhe,
  reforcoPorSeveridade,
  proximaAcao,
  proximaVirada,
  severidadeGhe,
  sintese,
  type Frase,
  type Severidade,
} from "@/src/core/services/cliente-narrativa.service";
import { normalizeText } from "@/src/core/utils/normalize";
import { cn } from "@/src/lib/utils";
import type { ClientePesquisa, ClienteQuorumGhe } from "@/src/types/cliente";

// Visão geral da pesquisa no desenho do relatório semanal COPSOQ: uma folha
// única, seções separadas por fio, cada uma com o que o número significa e o
// que fazer com ele.

const SEVERIDADE: Record<Severidade, { label: string; bar: string; text: string }> = {
  ok: { label: "Ritmo adequado", bar: "bg-primary", text: "text-primary" },
  atencao: { label: "Atenção", bar: "bg-primary", text: "text-primary" },
  prioridade: { label: "Prioridade", bar: "bg-aviso", text: "text-aviso" },
  critico: { label: "Crítico", bar: "bg-critico", text: "text-critico" },
};

function Kicker({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("font-display text-[0.71875rem] font-semibold uppercase tracking-[0.16em] text-primary", className)}>
      {children}
    </span>
  );
}

function Titulo({ frase, className }: { frase: Frase; className?: string }) {
  return (
    <h2 className={cn("mt-2.5 font-display text-[1.625rem] font-light leading-[1.25] text-foreground", className)}>
      {frase.texto} <b className="font-semibold">{frase.destaque}</b>
    </h2>
  );
}

function Secao({
  kicker,
  titulo,
  lead,
  nota,
  children,
}: {
  kicker: string;
  titulo: Frase;
  lead?: string;
  nota?: string;
  children?: React.ReactNode;
}) {
  return (
    <section className="animate-fade-in-up motion-reduce:animate-none">
      <div className="grid gap-x-12 gap-y-3 lg:grid-cols-[minmax(0,1fr)_200px]">
        <div>
          <Kicker>{kicker}</Kicker>
          <Titulo frase={titulo} />
          {lead ? <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">{lead}</p> : null}
        </div>
        {nota ? <aside className="pt-1.5 text-xs leading-relaxed text-muted-foreground">{nota}</aside> : null}
      </div>
      {children}
    </section>
  );
}

// Em várias campanhas o setor tem o mesmo nome do GHE ("GHE 3" / "GHE 3"): aí ele não diz nada.
function setoresDoGhe(ghe: ClienteQuorumGhe) {
  const nome = normalizeText(ghe.nome);
  return ghe.setores.filter((setor) => normalizeText(setor) !== nome);
}

const Fio = () => <div className="my-12 h-px bg-border" />;

function Kpi({ valor, label, descricao }: { valor: React.ReactNode; label: string; descricao: string }) {
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-5 border-t border-border pt-5">
      <strong className="font-display text-[2.75rem] font-light leading-[0.95] tabular-nums text-foreground">{valor}</strong>
      <div className="pt-1 text-xs leading-relaxed text-muted-foreground">
        <b className="mb-0.5 block font-display text-[0.8125rem] font-medium tracking-wide text-foreground">{label}</b>
        {descricao}
      </div>
    </div>
  );
}

// Barra fina com o ponto na ponta, do relatório semanal. Cresce do zero ao montar.
function BarraRelatorio({ percentual, cor, atraso }: { percentual: number; cor: string; atraso: number }) {
  const entrou = useEntrada();
  const largura = Math.min(100, Math.max(0, percentual));
  return (
    <div className="relative h-2 rounded-full bg-muted">
      <span
        className={cn(
          "relative block h-full rounded-full transition-[width] duration-[1200ms] ease-out motion-reduce:transition-none",
          cor,
        )}
        style={{ width: `${entrou ? largura : 0}%`, transitionDelay: `${atraso}ms` }}
      >
        <span className={cn("absolute -right-0.5 top-1/2 h-3 w-3 -translate-y-1/2 rounded-full ring-[3px] ring-card", cor)} />
      </span>
    </div>
  );
}

function AdesaoPorGhe({ ghes, coletaAberta }: { ghes: ClienteQuorumGhe[]; coletaAberta: boolean }) {
  const ordenados = [...ghes].sort((a, b) => percentualGhe(b) - percentualGhe(a));
  return (
    <>
      <div className="mt-9 border-b border-border pb-2.5 font-display text-[0.9375rem] font-medium">
        Por GHE
        <small className="mt-0.5 block font-sans text-xs font-normal text-muted-foreground">
          Percentual do mínimo de respostas de cada grupo, contando no máximo a própria meta.
        </small>
      </div>
      <div role="img" aria-label="Participação por GHE, em percentual do mínimo" className="mt-3">
        {ordenados.map((ghe, index) => {
          const severidade = coletaAberta ? severidadeGhe(ghe) : "ok";
          const percentual = percentualGhe(ghe);
          return (
            <div key={ghe.nome} className="grid grid-cols-[minmax(0,210px)_minmax(0,1fr)_76px] items-center gap-6 py-3">
              <div className="min-w-0">
                <p className="truncate font-display text-[0.84375rem] text-foreground" title={ghe.nome}>
                  {ghe.nome}
                </p>
                <p className="truncate text-[0.71875rem] text-muted-foreground" title={setoresDoGhe(ghe).join(", ")}>
                  {setoresDoGhe(ghe).length > 0
                    ? setoresDoGhe(ghe).join(" · ")
                    : `${ghe.colaboradores} ${ghe.colaboradores === 1 ? "colaborador" : "colaboradores"}`}
                </p>
              </div>
              <BarraRelatorio percentual={percentual} cor={SEVERIDADE[severidade].bar} atraso={150 + index * 90} />
              <div className="text-right">
                <p className="font-display text-[0.90625rem] font-medium tabular-nums">{percentual}%</p>
                <p className="text-[0.6875rem] tabular-nums text-muted-foreground">
                  {ghe.respostas} de {ghe.meta} mín.
                </p>
              </div>
            </div>
          );
        })}
      </div>
      {coletaAberta ? (
        <div className="mt-4 flex flex-wrap gap-5 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-2">
            <i className="h-2 w-2 rounded-full bg-primary" /> Ritmo adequado
          </span>
          <span className="inline-flex items-center gap-2">
            <i className="h-2 w-2 rounded-full bg-aviso" /> Precisa de reforço
          </span>
          <span className="inline-flex items-center gap-2">
            <i className="h-2 w-2 rounded-full bg-critico" /> Crítico
          </span>
        </div>
      ) : null}
    </>
  );
}

function OndeReforcar({ pesquisa }: { pesquisa: ClientePesquisa }) {
  const grupos = reforcoPorSeveridade(pesquisa);
  return (
    <div className="mt-10 border-t border-foreground">
      <div className="hidden grid-cols-[220px_minmax(0,1fr)_minmax(0,1fr)] gap-7 border-b border-border py-3 font-display text-[0.6875rem] font-medium uppercase tracking-[0.14em] text-muted-foreground md:grid">
        <span>Grupos</span>
        <span>Reforço recomendado</span>
        <span>Mensagem-chave</span>
      </div>
      {grupos.map((grupo) => {
        const setores = Array.from(new Set(grupo.ghes.flatMap(setoresDoGhe)));
        return (
          <div
            key={grupo.severidade}
            className="grid gap-3 border-b border-border py-5 md:grid-cols-[220px_minmax(0,1fr)_minmax(0,1fr)] md:gap-7"
          >
            <div>
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 font-display text-[0.6875rem] font-medium uppercase tracking-[0.14em]",
                  SEVERIDADE[grupo.severidade].text,
                )}
              >
                <i className="h-[0.4375rem] w-[0.4375rem] rounded-full bg-current" />
                {SEVERIDADE[grupo.severidade].label}
              </span>
              <b className="mt-1.5 block font-display text-[0.9375rem] font-medium leading-snug">
                {grupo.ghes.map((ghe) => ghe.nome).join(", ")}
              </b>
              {setores.length > 0 ? (
                <span className="block text-[0.71875rem] text-muted-foreground">{setores.join(" · ")}</span>
              ) : null}
              <span className="mt-1 block text-[0.71875rem] text-muted-foreground">
                Faltam {grupo.faltam} {grupo.faltam === 1 ? "resposta" : "respostas"}
              </span>
            </div>
            <p className="text-[0.84375rem] leading-relaxed text-muted-foreground">{grupo.acao}</p>
            <p className="text-[0.84375rem] leading-relaxed text-muted-foreground">{grupo.mensagem}</p>
          </div>
        );
      })}
    </div>
  );
}

function Processo({ pesquisa }: { pesquisa: ClientePesquisa }) {
  const entrou = useEntrada();
  const etapas = etapasNarradas(pesquisa);
  return (
    <div className="mt-10">
      {etapas.map((etapa, index) => (
        <div
          key={etapa.id}
          className="grid grid-cols-[22px_minmax(0,1fr)] items-baseline gap-x-5 gap-y-1 border-t border-border py-4 last:border-b sm:grid-cols-[26px_220px_minmax(0,1fr)]"
        >
          <span
            className={cn(
              "relative top-px h-2.5 w-2.5 rounded-full border-[1.5px] transition-[transform,background-color] duration-500 motion-reduce:transition-none",
              etapa.status === "pendente" && "border-muted-foreground/40 bg-card",
              etapa.status === "concluida" && "border-primary bg-primary",
              etapa.status === "atual" && "border-primary bg-primary shadow-[inset_0_0_0_2px_hsl(var(--card))]",
              entrou ? "scale-100" : "scale-0",
            )}
            style={{ transitionDelay: `${index * 160}ms` }}
          />
          <b
            className={cn(
              "font-display text-[0.90625rem] font-medium",
              etapa.status === "atual" ? "text-primary" : etapa.status === "pendente" ? "text-muted-foreground" : "text-foreground",
            )}
          >
            {etapa.label}
          </b>
          <small className="col-start-2 text-[0.8125rem] text-muted-foreground sm:col-start-auto">
            {etapa.descricao}
            {etapa.status === "atual" ? <span className="font-medium text-primary"> Etapa atual.</span> : null}
          </small>
        </div>
      ))}
    </div>
  );
}

export function PesquisaVisaoGeral({ pesquisa }: { pesquisa: ClientePesquisa }) {
  const quorum = pesquisa.quorum;
  const frase = sintese(pesquisa);
  const recado = emUmaFrase(pesquisa);
  const acao = proximaAcao(pesquisa);
  const { index: atualIndex, etapa } = etapaAtual(pesquisa);
  const reforcos = ondeReforcar(pesquisa);
  const taxa = quorum && quorum.totalColaboradores > 0 ? Math.round((quorum.totalRespostas / quorum.totalColaboradores) * 100) : 0;
  const ghesOk = quorum?.ghes.filter((ghe) => ghe.atingido).length ?? 0;

  return (
    <article className="bg-card px-6 py-10 shadow-[0_24px_60px_-40px_rgba(25,59,79,0.35)] sm:px-12 sm:py-12 print:shadow-none">
      <Secao
        kicker="Síntese"
        titulo={frase}
        lead={frase.lead}
        nota="Informações agregadas por grupo, sem exposição do conteúdo das respostas."
      >
        {recado ? (
          <div className="mt-8 max-w-2xl">
            <Kicker className="text-foreground">Em uma frase</Kicker>
            <p className="mt-2.5 font-display text-[1.1875rem] font-medium leading-snug">{recado}</p>
          </div>
        ) : null}

        <div className="mt-10 grid gap-x-14 gap-y-9 md:grid-cols-2">
          {quorum ? (
            <Kpi
              valor={<Contagem valor={quorum.percentual} sufixo="%" />}
              label="Participação mínima"
              descricao={`${quorum.respostasConsideradas} de ${quorum.respostasNecessarias} respostas necessárias, somando o mínimo de cada GHE.`}
            />
          ) : null}
          <Kpi
            valor={
              <span className="block pt-1.5 text-2xl font-normal">
                {etapa?.label.split(" ")[0] ?? "—"}
                <span className="mt-2 flex gap-1.5">
                  {pesquisa.etapas.map((item, index) => (
                    <i
                      key={item.id}
                      className={cn("h-2 w-2 rounded-full", index <= atualIndex ? "bg-primary" : "bg-border")}
                    />
                  ))}
                </span>
              </span>
            }
            label="Fase atual"
            descricao={
              atualIndex >= 0
                ? `${etapa?.label}: etapa ${atualIndex + 1} de ${pesquisa.etapas.length}.`
                : "A pesquisa ainda não começou."
            }
          />
          {quorum ? (
            <Kpi
              valor={<Contagem valor={quorum.totalRespostas} />}
              label="Respostas recebidas"
              descricao={`De ${quorum.totalColaboradores} colaboradores convidados: ${taxa}% de resposta.`}
            />
          ) : null}
          {quorum ? (
            <Kpi
              valor={
                <>
                  <Contagem valor={ghesOk} />
                  <span className="text-2xl text-muted-foreground">/{quorum.ghes.length}</span>
                </>
              }
              label="GHEs completos"
              descricao={
                pesquisa.coletaAberta && reforcos.length > 0
                  ? `${reforcos.length} ${reforcos.length === 1 ? "grupo em foco" : "grupos em foco"} para a comunicação.`
                  : "Grupos que atingiram o mínimo de respostas."
              }
            />
          ) : null}
        </div>
      </Secao>

      {quorum && quorum.ghes.length > 0 ? (
        <>
          <Fio />
          <Secao
            kicker="Participação"
            titulo={{ texto: "Adesão por", destaque: "grupo de exposição (GHE)" }}
            lead={
              pesquisa.coletaAberta
                ? "A distância entre as barras mostra onde o reforço de comunicação tem mais efeito."
                : "Como cada grupo terminou a coleta."
            }
            nota="O quórum fecha por grupo, nunca pela média geral: basta um grupo pendente para a etapa seguinte não abrir."
          >
            <AdesaoPorGhe ghes={quorum.ghes} coletaAberta={pesquisa.coletaAberta} />
          </Secao>
        </>
      ) : null}

      {reforcos.length > 0 ? (
        <>
          <Fio />
          <Secao
            kicker="Comunicação"
            titulo={{ texto: "Onde reforçar", destaque: "agora" }}
            lead={`${reforcos.length === 1 ? "Um grupo concentra" : `${reforcos.length} grupos concentram`} a menor tração da coleta. O reforço é de mobilização, não de cobrança nominal.`}
            nota="A ordem indica a urgência do reforço. Grupos fora desta lista seguem em ritmo adequado."
          >
            <OndeReforcar pesquisa={pesquisa} />
          </Secao>
        </>
      ) : null}

      <Fio />
      <Secao
        kicker="Processo"
        titulo={{ texto: "Onde a pesquisa", destaque: "está" }}
        lead={proximaVirada(pesquisa)}
        nota="Cada etapa só começa quando a anterior termina. As datas vêm do andamento registrado da pesquisa."
      >
        <Processo pesquisa={pesquisa} />
      </Secao>

      {temEvolucao(pesquisa) ? (
        <>
          <Fio />
          <Secao
            kicker="Linha do tempo"
            titulo={{ texto: "Quanto tempo", destaque: "cada etapa levou" }}
            nota="Da abertura da coleta até hoje (ou até a conclusão)."
          >
            <div className="mt-8">
              <PesquisaEvolucao pesquisa={pesquisa} />
            </div>
          </Secao>
        </>
      ) : null}

      <div className="mt-14 bg-muted/60 px-6 py-8 sm:px-10">
        <Kicker className="text-foreground">Próxima ação</Kicker>
        <p className="mt-3 max-w-2xl font-display text-lg leading-normal text-foreground">
          {acao.texto} <b className="font-semibold">{acao.destaque}</b>
        </p>
      </div>
    </article>
  );
}
