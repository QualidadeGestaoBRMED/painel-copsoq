"use client";

import { useEffect, useState } from "react";

import {
  AlarmClock,
  ArrowRight,
  CircleHelp,
  Flag,
  Loader2,
  Mail,
  MessageCircle,
  Pencil,
  QrCode,
  RefreshCw,
  RotateCcw,
  Send,
  Trash2,
  UserPlus,
  X,
  type LucideIcon,
} from "lucide-react";

import { Alert } from "@/src/components/ui/alert";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import {
  descreverHistoricoParticipante,
  type HistoricoEventoParticipanteView,
  type HistoricoTipo,
} from "@/src/core/services/participante-historico.service";
import { callApi } from "@/src/lib/painel-fetch";
import { cn } from "@/src/lib/utils";
import type { ParticipanteHistoricoEvento } from "@/src/types/participante";

// Linha do tempo de uma pessoa, ao lado do formulário de edição. Painel
// vertical, e não uma aba que troca o conteúdo do modal: o histórico é lido
// PARA decidir o que editar ("o e-mail voltou duas vezes, vou trocar o
// contato"), e esconder o formulário para mostrá-lo obrigaria a memorizar o que
// se acabou de ler. Os dois ficam na tela ao mesmo tempo.
//
// A fonte é a trilha da API (`/participante/{av}/{id}/history`), não a nossa
// (`reenvio_audit`): só ela registra o disparo automático, o canal e o motivo
// do provedor. As duas convivem — a nossa continua respondendo "quem mexeu por
// aqui" na linha de última modificação do formulário, que é o que abre isto.

// Não há paginação: a API devolve a linha do tempo inteira, ela é montada de uma
// vez e o que não couber na altura do painel se alcança rolando. Um botão de
// "mostrar mais" no meio do caminho só adiava a rolagem que ia acontecer de todo
// jeito, e um "10 por vez" cravado erraria nos dois sentidos — cortaria cedo num
// painel alto e mandaria rolar num baixo.

// Ícone por natureza do evento. É o que dá para varrer a coluna e achar "onde
// foi que mandaram de novo" sem ler título por título.
const ICONE_TIPO: Record<HistoricoTipo, LucideIcon> = {
  criacaoPesquisa: Flag,
  criacao: UserPlus,
  edicao: Pencil,
  exclusao: Trash2,
  envio: Send,
  reenvio: RotateCcw,
  lembrete: AlarmClock,
  processamento: RefreshCw,
  desconhecido: CircleHelp,
};

// Cor por natureza, dentro dos tokens do painel — e severidade ganha da
// natureza: uma notificação que falhou é vermelha, seja envio, reenvio ou
// lembrete, porque é o que o operador precisa achar primeiro.
const COR_TIPO: Record<HistoricoTipo, string> = {
  // Neutro: o nascimento da campanha é o marco de onde a linha do tempo começa,
  // não uma ação que alguém tomou nesta pessoa.
  criacaoPesquisa: "border-border bg-muted text-muted-foreground",
  criacao: "border-primary/40 bg-primary/10 text-primary",
  edicao: "border-border bg-muted text-muted-foreground",
  exclusao: "border-destructive/40 bg-destructive/10 text-destructive",
  envio: "border-primary/40 bg-primary/10 text-primary",
  reenvio: "border-primary/40 bg-primary/10 text-primary",
  lembrete: "border-amber-500/40 bg-amber-500/10 text-amber-500",
  processamento: "border-border bg-muted text-muted-foreground",
  desconhecido: "border-border bg-muted text-muted-foreground",
};

const COR_FALHA = "border-destructive/40 bg-destructive/10 text-destructive";

function Marcador({ evento }: { evento: HistoricoEventoParticipanteView }) {
  const Icone = ICONE_TIPO[evento.tipo];
  return (
    <span
      className={cn(
        "relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border",
        evento.falhou ? COR_FALHA : COR_TIPO[evento.tipo],
      )}
    >
      <Icone className="h-3 w-3" />
    </span>
  );
}

// As mesmas três etiquetas do formulário de participante (`CANAIS_EXIBIDOS`
// lá), na mesma ordem e com os mesmos ícones — é o vocabulário que o operador já
// lê duas telas antes. Só menores: aqui elas moram dentro de uma linha de
// histórico, não de um formulário.
const CANAIS_DA_ETIQUETA: Array<{ id: string; rotulo: string; Icone?: LucideIcon }> = [
  { id: "qrcode", rotulo: "QR Code", Icone: QrCode },
  { id: "email", rotulo: "E-mail", Icone: Mail },
  { id: "whatsapp", rotulo: "WhatsApp", Icone: MessageCircle },
];

// Dois escopos, porque canal quer dizer duas coisas diferentes conforme o evento:
//
//  · `cadastro` — o que a pessoa PODE usar. As três etiquetas aparecem sempre, e
//    a que o cadastro não tem fica apagada. QR Code sempre ligado, como no
//    formulário: ele segue o documento, obrigatório em todo cadastro do painel.
//  · `envio` — por onde a mensagem SAIU. Só o canal do evento, e nada apagado ao
//    lado: canal que não foi escolhido não foi recusado, e mostrá-lo cinza aqui
//    leria como falha que não houve. QR Code fica de fora — não é canal para a
//    API e nunca sai mensagem por ele.
function EtiquetasDeCanal({ canais, escopo }: { canais: string[]; escopo: "cadastro" | "envio" }) {
  const etiquetas =
    escopo === "cadastro"
      ? CANAIS_DA_ETIQUETA
      : // Uma etiqueta por canal do evento, e o canal que ainda não conhecemos
        // entra com o id cru em vez de sumir — `status` e `channel` são strings
        // abertas, e esconder o desconhecido é o histórico mentindo por omissão.
        canais.map((id) => CANAIS_DA_ETIQUETA.find((etiqueta) => etiqueta.id === id) ?? { id, rotulo: id });

  return (
    <span className="mt-1 flex flex-wrap gap-1">
      {etiquetas.map(({ id, rotulo, Icone }) => {
        const ativo = escopo === "envio" || id === "qrcode" || canais.includes(id);
        return (
          <Badge
            key={id}
            variant={ativo ? "default" : "muted"}
            // Miúdas para as três caberem lado a lado nos 19rem do painel. O
            // `whitespace-nowrap` é o que faz a diferença: o Badge não o tem, e
            // sem ele "QR Code" quebrava por dentro e empilhava as etiquetas uma
            // por linha em vez de a linha simplesmente ficar apertada.
            className={cn(
              "shrink-0 gap-0.5 whitespace-nowrap px-1 py-0 text-[9px] font-normal leading-4",
              !ativo && "border-dashed opacity-70",
            )}
          >
            {Icone ? <Icone className="h-2 w-2" /> : null}
            {rotulo}
          </Badge>
        );
      })}
    </span>
  );
}

// Uma linha "Rótulo: valor" do bloco de detalhe, no mesmo desenho das linhas de
// cadastro — o bloco é um só, venha ele de uma edição ou de um disparo.
function LinhaDetalhe({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <p className="rounded-md bg-muted/40 px-2 py-1 text-[11px]">
      <span className="text-muted-foreground">{rotulo}: </span>
      {children}
    </p>
  );
}

// O detalhe do evento, atrás do "mostrar". Serve aos dois tipos de linha:
//
//  · cadastro — um campo por linha. Contato e documento vêm sem valor (a API não
//    os repete), e na criação nem entram: lá todo campo nasce preenchido.
//  · disparo — o canal e por que não chegou. Nada de infraestrutura.
function DetalheDoEvento({ evento }: { evento: HistoricoEventoParticipanteView }) {
  return (
    <div className="mt-1.5 space-y-1">
      {/* Por onde saiu, um bloco por canal. Fica aqui, e não ao lado do título:
          o canal é detalhe do disparo, e uma etiqueta em cada linha da lista
          disputava a leitura com o que aconteceu. Um disparo em lote por
          WhatsApp e e-mail vira dois blocos aqui — na MESMA linha do tempo —
          em vez de duas linhas idênticas diferindo só no canal. */}
      {evento.canais.map((canal, indice) => (
        <div key={canal.canalId || indice} className="space-y-1 rounded-md bg-muted/40 px-2 py-1 text-[11px]">
          {/* Canal vazio é caso previsto no contrato (evento de notificação sem
              `channel` informado) — a linha de canal some, mas situação/motivo
              seguem valendo. */}
          {canal.canalId ? (
            <p>
              <span className="text-muted-foreground">Canal: </span>
              <EtiquetasDeCanal canais={[canal.canalId]} escopo="envio" />
              {/* Só quando o operador restringiu o disparo. É o que separa "saiu só
                  por e-mail porque escolheram" de "saiu só por e-mail porque ela não
                  tem WhatsApp" — duas leituras opostas da mesma etiqueta. */}
              {canal.restricaoDeCanal ? (
                <span className="ml-1 text-muted-foreground">{canal.restricaoDeCanal}</span>
              ) : null}
            </p>
          ) : null}

          {/* A situação só aparece quando não há causa traduzida: com ela,
              "falha permanente" seria a mesma notícia duas vezes, e a segunda
              em jargão. */}
          {canal.situacao ? (
            <p>
              <span className="text-muted-foreground">Situação: </span>
              <span className={cn("font-medium", canal.falhou ? "text-destructive" : "text-foreground")}>
                {canal.situacao}
              </span>
            </p>
          ) : null}

          {/* Por que não chegou e o que fazer, nas mesmas palavras do
              formulário — a mesma falha não pode ser descrita de dois jeitos
              em duas telas. */}
          {canal.causa ? (
            <p>
              <span className="text-muted-foreground">Motivo: </span>
              <span className="font-medium text-destructive">{canal.causa}</span>
            </p>
          ) : null}
        </div>
      ))}

      {evento.alteracoes.map((alteracao) => (
        <LinhaDetalhe key={alteracao.campo} rotulo={alteracao.rotulo}>
          {alteracao.canais ? (
            <EtiquetasDeCanal canais={alteracao.canais} escopo="cadastro" />
          ) : alteracao.de === null && alteracao.para === null ? (
            // Contato e documento vêm em `fields` e nunca em `values` — a API não
            // repete dado pessoal. Em cinza, porque isto é o estado do campo e
            // não o conteúdo dele. Só chega aqui em edição: na criação estes
            // campos nem entram na lista.
            //
            // "removido" quando os canais que sobraram provam que o contato foi
            // apagado, e não trocado — a diferença entre "não dá mais para
            // mandar WhatsApp para essa pessoa" e "mandaram para outro número".
            <span className="text-muted-foreground">{alteracao.removido ? "removido" : "alterado"}</span>
          ) : (
            <>
              {/* O riscado só aparece quando a API mandou o valor anterior. Sem
                  ele, um "(vazio)" à esquerda afirmaria que o campo estava em
                  branco antes — coisa diferente de não sabermos. */}
              {alteracao.de === null ? null : (
                <>
                  <span className="text-muted-foreground line-through">{alteracao.de}</span>
                  <ArrowRight className="mx-1 inline h-3 w-3 align-[-2px] text-muted-foreground" />
                </>
              )}
              <span className="break-all font-medium text-foreground">{alteracao.para ?? "(vazio)"}</span>
            </>
          )}
        </LinhaDetalhe>
      ))}

      {/* O que o payload traz além dos campos: fluxo e tipo de link num
          disparo, respostas, quórum e avisos num reprocessamento. */}
      {evento.detalhes.map((detalhe) => (
        <LinhaDetalhe key={detalhe.rotulo} rotulo={detalhe.rotulo}>
          <span className="break-words font-medium text-foreground">{detalhe.valor}</span>
        </LinhaDetalhe>
      ))}

      {/* `provider` e `retries` não viram linha. Mandrill/SMTP/Infobip e a
          contagem de retentativas de TRANSPORTE são infraestrutura nossa: não
          mudam nada do que o operador faz com o evento — a mensagem chegou ou
          não, e isso o motivo já diz —, e ocupavam duas linhas em todo disparo
          da lista. Quem investiga o transporte vai ao log, não a esta tela. */}
    </div>
  );
}

function EventoLinha({ evento, ultimo }: { evento: HistoricoEventoParticipanteView; ultimo: boolean }) {
  // Fechado por padrão: uma criação sozinha traz sete campos, e a linha do tempo
  // deixaria de ser varrível se cada evento despejasse o cadastro inteiro.
  const [detalheAberto, setDetalheAberto] = useState(false);
  const temDetalhe = Boolean(evento.alteracoes.length || evento.detalhes.length || evento.canais.length);
  return (
    <li className="relative flex gap-2.5 pb-3">
      {/* O fio que amarra os marcadores. Não desce no último para a linha do
          tempo não parecer cortada num evento que não existe. */}
      {ultimo ? null : <span className="absolute left-3 top-6 h-full w-px -translate-x-1/2 bg-border" />}
      <Marcador evento={evento} />

      <div className="min-w-0 flex-1">
        <span className={cn("text-xs font-medium", evento.falhou ? "text-destructive" : "text-foreground")}>
          {evento.titulo}
        </span>

        <p className="mt-0.5 text-[11px] text-muted-foreground">
          {/* Só o nome: `autor` já vem "automático" quando não houve pessoa
              atrás, então a linha não precisa de dois caminhos. */}
          {evento.autor} · {evento.quando}
        </p>

        {/* Em linha própria, abaixo — e não colado na data: pendurado no fim de
            "breno.rios · 27 de agosto de 2026 09:37" ele lia como mais um dado
            do evento, quando é o controle que abre o resto dele. */}
        {temDetalhe ? (
          <button
            type="button"
            onClick={() => setDetalheAberto((atual) => !atual)}
            aria-expanded={detalheAberto}
            // O texto visível é só "mostrar": o que ele abre fica dito aqui, e
            // muda com a natureza do evento — campos numa criação ou edição,
            // dados do envio num disparo.
            aria-label={`${detalheAberto ? "Esconder" : "Mostrar"} ${
              evento.tipo === "criacao"
                ? "o que foi preenchido"
                : evento.alteracoes.length
                  ? "o que foi alterado"
                  : "os dados do envio"
            }`}
            // Discreto como o "Excluir participante" do formulário — mesmo tom
            // apagado, sem sublinhado em repouso —, e só no hover ele assume a
            // cor da ação. Em destaque, ele competia com o título do evento numa
            // lista onde toda linha tem um.
            className="mt-0.5 block text-[11px] text-muted-foreground underline-offset-2 transition-colors hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            {detalheAberto ? "esconder" : "mostrar"}
          </button>
        ) : null}

        {/* Nada de status solto na linha: quem varre a coluna já vê pelo
            marcador e pelo título em vermelho que aquele evento falhou, e o
            porquê é explicação — explicação mora no detalhe. */}
        {temDetalhe && detalheAberto ? <DetalheDoEvento evento={evento} /> : null}
      </div>
    </li>
  );
}

export function HistoricoParticipante({
  cardId,
  participanteId,
  nome,
  onClose,
}: {
  cardId: string;
  participanteId: string;
  nome: string | null;
  onClose: () => void;
}) {
  const [eventos, setEventos] = useState<HistoricoEventoParticipanteView[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setErro(null);
    callApi<{ eventos: ParticipanteHistoricoEvento[] }>(
      `/api/participantes/${participanteId}/historico?cardId=${encodeURIComponent(cardId)}`,
    ).then((result) => {
      if (cancelled) return;
      if (result.ok) setEventos(descreverHistoricoParticipante(result.data.eventos ?? []));
      else setErro(result.error);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [cardId, participanteId]);

  return (
    // `flex-1` em vez de `h-full`: o card em volta já é uma coluna flex com
    // altura definida, e é o flex que dá o piso para o `min-h-0` da lista rolar
    // por dentro em vez de esticar o painel para fora da tela.
    <div className="flex min-h-0 w-full flex-1 flex-col">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h4 className="text-base font-semibold">Atividades</h4>
        </div>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Fechar histórico">
          <X className="h-4 w-4" />
        </Button>
      </div>

      {/* A altura é a do formulário ao lado, e não muda com o conteúdo: a lista
          inteira é montada e rola por dentro. A barra é fina e da cor da borda —
          existe para dizer que há mais coisa embaixo, não para disputar atenção
          com a linha do tempo. */}
      <div
        className={cn(
          "mt-3 min-h-0 flex-1 overflow-y-auto pr-1",
          "[scrollbar-color:hsl(var(--border))_transparent] [scrollbar-width:thin]",
          "[&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border",
          "[&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar]:w-1.5",
        )}
      >
        {loading ? (
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Carregando atividades…
          </p>
        ) : null}

        {erro ? (
          <Alert variant="destructive" className="text-xs">
            {erro}
          </Alert>
        ) : null}

        {/* Lista vazia é resposta, não falha: a API distingue "existe e nunca foi
            notificado" (200 com zero evento) de "não existe" (404, que vira o
            erro acima). Dizer isso evita o operador achar que a tela quebrou. */}
        {!loading && !erro && eventos && !eventos.length ? (
          <p className="text-xs text-muted-foreground">
            Nada registrado para esta pessoa ainda — nenhum envio, nenhuma alteração.
          </p>
        ) : null}

        {eventos?.length ? (
          <ul className="relative">
            {eventos.map((evento, indice) => (
              <EventoLinha key={evento.id} evento={evento} ultimo={indice === eventos.length - 1} />
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}
