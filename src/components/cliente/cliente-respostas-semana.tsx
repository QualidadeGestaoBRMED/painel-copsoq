"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { CalendarDays, Check, ChevronDown } from "lucide-react";

import { QUANDO_RESPONDEM_MOCK, type QuandoRespondemDados } from "@/src/components/cliente/cliente-quando-respondem";
import { Secao } from "@/src/components/cliente/cliente-secao";
import { useEntrada } from "@/src/components/cliente/cliente-motion";
import { cn } from "@/src/lib/utils";

const ALTURA = 104;
// Altura mínima de um segmento com rótulo, em px.
const ALTURA_ROTULO = 26;
const DIAS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const DIA_POR_EXTENSO = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];
const DIA_NO_PLURAL = ["Segundas", "Terças", "Quartas", "Quintas", "Sextas", "Sábados", "Domingos"];
// Do mais claro ao mais escuro: manhã embaixo, noite no topo da coluna.
const PERIODOS = [
  { id: "Manhã", cor: "#bfe0e7" },
  { id: "Tarde", cor: "#3E98AD" },
  { id: "Noite", cor: "#00667C" },
] as const;

const DIA_MS = 86_400_000;
const MAX_DIAS = 120;

type Escopo = { tipo: "todos" } | { tipo: "mes" | "semana" | "dia"; indice: number };
type Dia = { data: Date; semana: number; mes: string; peso: number };

const semanaDe = (dia: number) => `${dia + 1}ª semana`;
const curto = (data: Date) => data.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
const mesRotulo = (data: Date) => data.toLocaleDateString("pt-BR", { month: "long", year: "numeric" }).replace(/^./, (c) => c.toUpperCase());
const diaDaSemana = (data: Date) => (data.getDay() + 6) % 7;

// MOCK: a coleta é mais forte logo depois do convite e cai com o tempo, seguindo o peso de cada
// dia da semana. Troque pelos dados reais da API quando a pesquisa informar data e hora.
function montarDias(inicio: number, fim: number, dados: QuandoRespondemDados): Dia[] {
  const total = Math.min(MAX_DIAS, Math.max(1, Math.ceil((fim - inicio) / DIA_MS)));
  return Array.from({ length: total }, (_, i) => {
    const data = new Date(inicio + i * DIA_MS);
    const peso = Math.exp(-i / 12) * ((dados.dias[diaDaSemana(data)]?.valor ?? 0) / 100) * (1 + 0.15 * Math.sin(i * 1.7));
    return { data, semana: Math.floor(i / 7), mes: mesRotulo(data), peso };
  });
}

function sorteador(semente: number) {
  let estado = semente >>> 0 || 1;
  return () => {
    estado = (estado + 0x6d2b79f5) >>> 0;
    let t = estado;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// MOCK: reparte as respostas reais, uma a uma, entre os dias da coleta e os períodos do dia.
// Cada resposta cai num único dia e período, então as contagens são inteiras e somam o total
// da pesquisa: com 6 respostas, só 6 células ficam com 1 (ou mais) e o resto fica em zero.
// Determinístico para a mesma pesquisa. Troque pelas respostas com data e hora da API.
function distribuirRespostas(total: number, dias: Dia[], dados: QuandoRespondemDados, semente: number): number[][] {
  const matriz = dias.map(() => PERIODOS.map(() => 0));
  const sorte = sorteador(semente);
  const soma = dias.reduce((acc, dia) => acc + dia.peso, 0);
  if (soma <= 0) return matriz;
  for (let n = 0; n < total; n += 1) {
    let alvo = sorte() * soma;
    let i = dias.findIndex((dia) => (alvo -= dia.peso) < 0);
    if (i < 0) i = dias.length - 1;
    const divisao = divisaoPeriodos(dados, diaDaSemana(dias[i].data));
    let sorteio = sorte();
    let p = divisao.findIndex((parte) => (sorteio -= parte) < 0);
    if (p < 0) p = PERIODOS.length - 1;
    matriz[i][p] += 1;
  }
  return matriz;
}

// Quanto de cada dia da semana (0..1) cai em manhã, tarde e noite.
function divisaoPeriodos(dados: QuandoRespondemDados, d: number) {
  const pesos = PERIODOS.map((periodo) => {
    const total = dados.periodos.find((item) => item.rotulo === periodo.id)?.valor ?? 0;
    const doDia = dados.diasPorPeriodo[periodo.id]?.find((item) => item.rotulo === DIAS[d])?.valor ?? 0;
    return total * doDia;
  });
  const soma = pesos.reduce((acc, valor) => acc + valor, 0) || 1;
  return pesos.map((valor) => valor / soma);
}

const noEscopo = (escopo: Escopo, dia: Dia, indice: number, meses: string[]) =>
  escopo.tipo === "todos" ||
  (escopo.tipo === "dia" && escopo.indice === indice) ||
  (escopo.tipo === "semana" && escopo.indice === dia.semana) ||
  (escopo.tipo === "mes" && meses[escopo.indice] === dia.mes);

// Seletor de período sem poluir a tela: um botão que abre um painel com Mês, Semana ou Dia,
// e uma lista curta do que existe dentro da pesquisa.
function SeletorPeriodo({
  dias,
  meses,
  escopo,
  rotulo,
  onChange,
}: {
  dias: Dia[];
  meses: string[];
  escopo: Escopo;
  rotulo: string;
  onChange: (escopo: Escopo) => void;
}) {
  const [aberto, setAberto] = useState(false);
  const [aba, setAba] = useState<"mes" | "semana" | "dia">("semana");
  const raiz = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberto) return;
    const fora = (event: MouseEvent) => {
      if (!raiz.current?.contains(event.target as Node)) setAberto(false);
    };
    // O Esc fecha só o painel, não o modal da unidade.
    const esc = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      setAberto(false);
    };
    document.addEventListener("mousedown", fora);
    window.addEventListener("keydown", esc, true);
    return () => {
      document.removeEventListener("mousedown", fora);
      window.removeEventListener("keydown", esc, true);
    };
  }, [aberto]);

  const semanas = Array.from(new Set(dias.map((dia) => dia.semana)));
  const opcoes: Array<{ chave: string; texto: string; detalhe: string; escopo: Escopo }> =
    aba === "mes"
      ? meses.map((mes, indice) => ({ chave: mes, texto: mes, detalhe: "", escopo: { tipo: "mes", indice } }))
      : aba === "semana"
        ? semanas.map((indice) => {
            const doPeriodo = dias.filter((dia) => dia.semana === indice);
            return {
              chave: `s${indice}`,
              texto: semanaDe(indice),
              detalhe: `${curto(doPeriodo[0].data)} a ${curto(doPeriodo[doPeriodo.length - 1].data)}`,
              escopo: { tipo: "semana", indice },
            };
          })
        : dias.map((dia, indice) => ({
            chave: `d${indice}`,
            texto: `${curto(dia.data)} · ${DIAS[diaDaSemana(dia.data)]}`,
            detalhe: "",
            escopo: { tipo: "dia", indice },
          }));
  const igual = (a: Escopo, b: Escopo) => a.tipo === b.tipo && (a.tipo === "todos" || (b.tipo !== "todos" && a.indice === b.indice));
  const escolher = (proximo: Escopo) => {
    onChange(proximo);
    setAberto(false);
  };

  return (
    <div ref={raiz} className="relative">
      <button
        type="button"
        aria-haspopup="true"
        aria-expanded={aberto}
        onClick={() => setAberto((atual) => !atual)}
        className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <CalendarDays className="h-3.5 w-3.5" />
        {rotulo}
        <ChevronDown className="h-3 w-3" />
      </button>
      {aberto ? (
        <div className="absolute right-0 top-8 z-20 w-64 rounded-lg border border-border bg-card p-2 shadow-[0_10px_30px_rgba(25,59,79,0.14)]">
          <div role="tablist" aria-label="Agrupar por" className="grid grid-cols-3 gap-0.5 rounded-md bg-muted p-0.5">
            {(
              [
                { id: "mes", rotulo: "Mês" },
                { id: "semana", rotulo: "Semana" },
                { id: "dia", rotulo: "Dia" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={aba === item.id}
                onClick={() => setAba(item.id)}
                className={cn(
                  "rounded py-1 text-xs font-medium transition-colors",
                  aba === item.id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {item.rotulo}
              </button>
            ))}
          </div>
          <ul className="mt-2 max-h-56 overflow-y-auto" role="listbox" aria-label="Período">
            {[{ chave: "todos", texto: "Toda a pesquisa", detalhe: "", escopo: { tipo: "todos" } as Escopo }, ...opcoes].map((opcao) => {
              const ativa = igual(opcao.escopo, escopo);
              return (
                <li key={opcao.chave}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={ativa}
                    onClick={() => escolher(opcao.escopo)}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm hover:bg-muted/60",
                      ativa && "bg-primary/10 font-medium text-primary",
                    )}
                  >
                    <span className="flex-1 truncate">{opcao.texto}</span>
                    {opcao.detalhe ? <span className="text-xs text-muted-foreground">{opcao.detalhe}</span> : null}
                    {ativa ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

// Respostas por dia da semana, em barras empilhadas por manhã, tarde e noite. O período
// (mês, semana ou dia da pesquisa) recorta os dados; clicar numa coluna abre o detalhe do dia.
export function RespostasSemana({
  inicio,
  fim,
  totalRespostas,
  dados = QUANDO_RESPONDEM_MOCK,
}: {
  inicio: number;
  fim: number;
  totalRespostas: number | null;
  dados?: QuandoRespondemDados;
}) {
  const entrou = useEntrada();
  const [escopo, setEscopo] = useState<Escopo>({ tipo: "todos" });
  const [foco, setFoco] = useState<string | null>(null);
  // Segmento sob o mouse: a dica de ferramenta vem dele, já que o número nem sempre cabe na barra.
  const [dica, setDica] = useState<{ d: number; p: number } | null>(null);
  const [diaEscolhido, setDiaEscolhido] = useState<number | null>(null);

  const dias = useMemo(() => montarDias(inicio, fim, dados), [inicio, fim, dados]);
  const meses = useMemo(() => Array.from(new Set(dias.map((dia) => dia.mes))), [dias]);
  const recebidas = useMemo(() => distribuirRespostas(totalRespostas ?? 0, dias, dados, Math.floor(inicio / DIA_MS) * 31 + (totalRespostas ?? 0)), [totalRespostas, dias, dados, inicio]);
  const doEscopo = dias.filter((dia, indice) => noEscopo(escopo, dia, indice, meses));

  // Respostas de cada período em cada dia da semana, no recorte escolhido (números inteiros).
  const contagens = useMemo(() => {
    const matriz = PERIODOS.map(() => DIAS.map(() => 0));
    dias.forEach((dia, indice) => {
      if (!noEscopo(escopo, dia, indice, meses)) return;
      recebidas[indice].forEach((quantidade, p) => {
        matriz[p][diaDaSemana(dia.data)] += quantidade;
      });
    });
    return matriz;
  }, [dias, meses, escopo, recebidas]);

  const respostasDoRecorte = contagens.flat().reduce((acc, valor) => acc + valor, 0);
  // Percentuais (0..1) sobre o total do recorte.
  const linhas = contagens.map((linha) => linha.map((valor) => (respostasDoRecorte > 0 ? valor / respostasDoRecorte : 0)));
  const totaisDia = DIAS.map((_, d) => linhas.reduce((acc, linha) => acc + linha[d], 0));
  const totaisPeriodo = linhas.map((linha) => linha.reduce((acc, valor) => acc + valor, 0));
  const maximo = Math.max(...totaisDia, 0.0001);
  const pct = (valor: number) => Math.round(valor * 100);

  // Dia sem nenhuma resposta no recorte não aparece no gráfico.
  const visiveis = DIAS.map((_, d) => d).filter((d) => totaisDia[d] > 0);

  // Largura real de cada coluna e do vão, medidas na tela: o dia em foco desliza até a primeira
  // coluna e o painel de detalhes começa logo depois dele, em qualquer largura do modal.
  const grade = useRef<HTMLDivElement>(null);
  const [medidas, setMedidas] = useState({ celula: 80, vao: 10 });
  useEffect(() => {
    const el = grade.current;
    if (!el) return;
    const medir = () => {
      const primeiro = el.firstElementChild as HTMLElement | null;
      if (primeiro) setMedidas({ celula: primeiro.offsetWidth, vao: parseFloat(getComputedStyle(el).columnGap) || 10 });
    };
    medir();
    const observer = new ResizeObserver(medir);
    observer.observe(el);
    return () => observer.disconnect();
  }, [visiveis.length]);
  // O destaque ocupa no máximo 7rem; o resto da largura fica para o painel.
  const larguraFoco = Math.min(medidas.celula, 7 * (parseFloat(typeof document === "undefined" ? "16" : getComputedStyle(document.documentElement).fontSize) || 16));

  // Escolhendo um dia do calendário, o detalhe dele abre direto.
  const diaFixo = escopo.tipo === "dia" && doEscopo[0] ? diaDaSemana(doEscopo[0].data) : null;
  const candidato = diaFixo ?? diaEscolhido;
  const diaAberto = candidato !== null && visiveis.includes(candidato) ? candidato : null;
  // Em foco mostra só o quantitativo; sem total de respostas, cai para o percentual.
  const temContagem = totalRespostas !== null;
  const ocorrenciasDe = (d: number) => doEscopo.filter((dia) => diaDaSemana(dia.data) === d).length;
  // Mais de um mesmo dia da semana no recorte (um mês, várias semanas): "Quintas", não "Quinta".
  const ocorrencias = diaAberto === null ? 0 : doEscopo.filter((dia) => diaDaSemana(dia.data) === diaAberto).length;
  const nomeDoDia = diaAberto === null ? "" : ocorrencias > 1 ? DIA_NO_PLURAL[diaAberto] : DIA_POR_EXTENSO[diaAberto];
  const respostasDoDia = diaAberto === null ? 0 : contagens.reduce((acc, linha) => acc + linha[diaAberto], 0);

  const rotulo =
    escopo.tipo === "todos"
      ? "Toda a pesquisa"
      : escopo.tipo === "mes"
        ? (meses[escopo.indice] ?? "Mês")
        : escopo.tipo === "semana"
          ? semanaDe(escopo.indice)
          : doEscopo[0]
            ? `${curto(doEscopo[0].data)} · ${DIAS[diaDaSemana(doEscopo[0].data)]}`
            : "Dia";
  const escopoTexto = escopo.tipo === "todos" ? "da pesquisa" : escopo.tipo === "dia" ? "do dia" : escopo.tipo === "semana" ? "da semana" : "do mês";
  const voltar = () => (diaFixo !== null ? setEscopo({ tipo: "todos" }) : setDiaEscolhido(null));

  const seletor = (
    <SeletorPeriodo
      dias={dias}
      meses={meses}
      escopo={escopo}
      rotulo={rotulo}
      onChange={(proximo) => {
        setEscopo(proximo);
        setDiaEscolhido(null);
      }}
    />
  );

  return (
    <Secao
      tour="modal-quando"
      title="Respostas por dia da semana"
      description={`% do total de respostas recebidas${totalRespostas !== null ? ` (${totalRespostas} ${totalRespostas === 1 ? "resposta" : "respostas"})` : ""}, por dia da semana.`}
      aside={seletor}
    >
    <div>
      {escopo.tipo !== "todos" && respostasDoRecorte > 0 ? (
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {respostasDoRecorte} {respostasDoRecorte === 1 ? "resposta" : "respostas"} neste período
        </p>
      ) : null}

      <div className="relative mt-3" style={{ height: ALTURA + 44 }}>
        {visiveis.length === 0 ? (
          <p className="flex h-full items-center justify-center text-sm text-muted-foreground">Nenhuma resposta neste período.</p>
        ) : (
        <div
          ref={grade}
          role="group"
          aria-label="Respostas por dia da semana, empilhadas por manhã, tarde e noite"
          className="grid h-full items-end gap-2.5"
          style={{ gridTemplateColumns: `repeat(${visiveis.length}, minmax(0, 1fr))` }}
        >
          {visiveis.map((d, posicao) => {
            const dia = DIAS[d];
            const altura = entrou ? (ALTURA * totaisDia[d]) / maximo : 0;
            const escolhido = diaAberto === d;
            return (
              <button
                key={dia}
                type="button"
                aria-pressed={escolhido}
                aria-label={`${DIA_POR_EXTENSO[d]}: ${pct(totaisDia[d])}% das respostas. ${escolhido ? "Voltar a todos os dias" : "Ver detalhes do dia"}`}
                disabled={diaAberto !== null && !escolhido}
                onClick={() => (escolhido ? voltar() : setDiaEscolhido(d))}
                // O dia escolhido desliza até a primeira coluna; os outros somem.
                style={{ transform: escolhido ? `translateX(${-posicao * (medidas.celula + medidas.vao) - (medidas.celula - larguraFoco) / 2}px)` : undefined }}
                className={cn(
                  "flex h-full min-w-0 flex-col items-center justify-end gap-1.5 rounded-lg text-xs text-muted-foreground transition-[transform,opacity,background-color] duration-500 ease-in-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none",
                  diaAberto === null && "hover:bg-muted/60",
                  diaAberto !== null && !escolhido && "pointer-events-none opacity-0",
                )}
              >
                <em className={cn("not-italic tabular-nums text-foreground", escolhido && temContagem ? "rounded bg-muted px-1.5 py-px font-medium text-foreground" : "font-medium")}>
                  {escolhido && temContagem ? respostasDoDia : `${pct(totaisDia[d])}%`}
                </em>
                <div className="relative flex w-full justify-center">
                {dica?.d === d && !escolhido ? (
                  <span
                    role="tooltip"
                    className="pointer-events-none absolute bottom-[calc(100%+0.25rem)] left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-md bg-foreground px-2.5 py-1.5 text-center text-xs font-normal leading-snug text-background shadow-lg"
                  >
                    <b className="block font-semibold">
                      {ocorrenciasDe(d) > 1 ? DIA_NO_PLURAL[d] : DIA_POR_EXTENSO[d]} · {PERIODOS[dica.p].id}
                    </b>
                    {temContagem ? `${contagens[dica.p][d]} ${contagens[dica.p][d] === 1 ? "resposta" : "respostas"} · ` : ""}
                    {pct(linhas[dica.p][d])}%
                  </span>
                ) : null}
                <div
                  className={cn(
                    "flex w-full flex-col-reverse overflow-hidden rounded-t-[5px] rounded-b-sm transition-[height] duration-700 ease-out motion-reduce:transition-none",
                    escolhido ? "max-w-[5.5rem]" : "max-w-[4.5rem]",
                  )}
                  // Em foco, cada período com resposta ganha altura mínima para caber o número.
                  style={{ height: Math.max(4, altura, escolhido ? linhas.filter((linha) => linha[d] > 0).length * ALTURA_ROTULO : 0) }}
                >
                  {PERIODOS.map((periodo, p) => {
                    const parte = totaisDia[d] > 0 ? linhas[p][d] / totaisDia[d] : 0;
                    return (
                      <span
                        key={periodo.id}
                        onMouseEnter={() => {
                          setFoco(periodo.id);
                          setDica({ d, p });
                        }}
                        onMouseLeave={() => {
                          setFoco(null);
                          setDica(null);
                        }}
                        className={cn("flex items-center justify-center font-medium tabular-nums transition-opacity", escolhido ? "text-sm font-semibold" : "text-[0.625rem]", p === 0 ? "text-foreground/70" : "text-white", foco && foco !== periodo.id && "opacity-35")}
                        style={{ flex: `${parte} 1 0`, minHeight: escolhido && parte > 0 ? ALTURA_ROTULO : undefined, backgroundColor: periodo.cor }}
                      >
                        {escolhido
                          ? parte > 0
                            ? (temContagem ? contagens[p][d] : `${pct(linhas[p][d])}%`)
                            : null
                          : null}
                      </span>
                    );
                  })}
                </div>
                </div>
                <span className={cn(escolhido && "font-semibold text-primary")}>{dia}</span>
              </button>
            );
          })}
        </div>
        )}

        {/* Drill-down: com a barra à esquerda, o foco vai para o quantitativo do dia e dos períodos. */}
        <div
          aria-live="polite"
          className={cn(
            "absolute inset-y-0 right-0 flex flex-col justify-center transition-[opacity,transform] duration-500 motion-reduce:transition-none",
            diaAberto !== null ? "translate-x-0 opacity-100 delay-200" : "pointer-events-none translate-x-4 opacity-0",
          )}
          style={{ left: larguraFoco + medidas.vao * 2 }}
        >
          {diaAberto !== null ? (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <p className="font-display text-lg font-semibold">{nomeDoDia}</p>
                <button type="button" onClick={voltar} className="text-[0.8125rem] font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  {diaFixo !== null ? "Ver toda a pesquisa" : "Ver todos os dias"}
                </button>
              </div>
              {temContagem ? null : (
                <p className="mt-0.5 text-[0.8125rem] text-muted-foreground">{`${pct(totaisDia[diaAberto])}% do total ${escopoTexto}`}</p>
              )}
              <ul className="mt-3 grid gap-2.5">
                {PERIODOS.map((periodo, p) => {
                  const doDia = totaisDia[diaAberto] > 0 ? linhas[p][diaAberto] / totaisDia[diaAberto] : 0;
                  return (
                    <li key={periodo.id} className="grid grid-cols-[3.5rem_minmax(0,1fr)_auto] items-center gap-3 text-[0.8125rem]">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-[3px]" style={{ backgroundColor: periodo.cor }} />
                        {periodo.id}
                      </span>
                      <span className="h-2.5 overflow-hidden rounded-full bg-[#eceff1]">
                        <span className="block h-full rounded-full transition-[width] duration-700 ease-out motion-reduce:transition-none" style={{ width: `${pct(doDia)}%`, backgroundColor: periodo.cor }} />
                      </span>
                      <span className="w-14 text-right tabular-nums">
                        {temContagem ? <b className="font-semibold text-foreground">{contagens[p][diaAberto]}</b> : <span className="text-muted-foreground">{pct(doDia)}%</span>}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : null}
        </div>
      </div>

      {/* Com um dia em foco, o detalhe à direita já nomeia os períodos: sem legenda repetida. */}
      {diaAberto === null ? (
      <ul className="mt-3 flex flex-wrap justify-center gap-x-5 gap-y-1 text-xs text-muted-foreground">
        {PERIODOS.map((periodo, p) => (
          <li
            key={periodo.id}
            onMouseEnter={() => setFoco(periodo.id)}
            onMouseLeave={() => setFoco(null)}
            className="inline-flex items-center gap-1.5"
          >
            <span className="h-2.5 w-2.5 rounded-[3px]" style={{ backgroundColor: periodo.cor }} />
            {periodo.id}
            <b className="font-medium tabular-nums text-foreground">{pct(totaisPeriodo[p])}%</b>
          </li>
        ))}
      </ul>
      ) : null}
    </div>
    </Secao>
  );
}
