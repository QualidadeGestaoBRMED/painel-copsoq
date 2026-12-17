"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  ChevronDown,
  Download,
  History,
  IdCard,
  Loader2,
  Mail,
  MessageCircle,
  CircleHelp,
  Pencil,
  Plus,
  QrCode,
  Search,
  Send,
  Trash2,
  TriangleAlert,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { createPortal } from "react-dom";
import PhoneInput from "react-phone-number-input";
import ptBR from "react-phone-number-input/locale/pt-BR.json";
import "react-phone-number-input/style.css";

import { HistoricoParticipante } from "@/src/components/dashboard/participante-historico";
import { Alert, AlertDescription, AlertTitle } from "@/src/components/ui/alert";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";
import {
  buildCreatePayload,
  buildPatchPayload,
  canaisComRecusa,
  canaisDisponiveis,
  causasDeEnvio,
  contagemEnvios,
  EMPTY_PARTICIPANTE_FORM,
  envioConhecido,
  filterParticipantes,
  formatDocumento,
  formValuesFromParticipante,
  motivoBloqueioEdicao,
  notificacoesDe,
  nuncaHouveEnvio,
  PARTICIPANTE_CANAIS,
  resumoParticipantes,
  validateParticipanteForm,
  type ParticipanteFiltro,
  type ParticipanteFiltroEnvio,
  type ParticipanteFormValues,
} from "@/src/core/services/participante-form.service";
import { callApi } from "@/src/lib/painel-fetch";
import { baixarParticipantesXlsx } from "@/src/lib/participantes-xlsx";
import { cn } from "@/src/lib/utils";
import type {
  Participante,
  ParticipanteCanal,
  ParticipanteFieldError,
  ParticipanteListItem,
  ParticipanteNotificacao,
} from "@/src/types/participante";

// CRUD de participantes de uma pesquisa COPSOQ, embutido na árvore da pesquisa
// dentro do modal do card. Consome as rotas /api/participantes (BFF) — a chave
// da API COPSOQ nunca chega ao browser.
//
// O que molda esta tela:
//  1. A listagem vem inteira e mascarada (sem paginação/busca na API) → filtro,
//     busca e paginação são feitos aqui; editar exige um GET unitário para ter os
//     dados reais.
//  2. Salvar não convida: convidar é ação própria, por participante e com o canal
//     escolhido a dedo. Cadastrar e editar oferecem o envio em seguida — é o
//     momento em que o operador está pensando naquela pessoa, e é o único lugar
//     de onde o convite sai.
//  3. Excluir é a desativação da API: definitiva (não há reativar do outro lado) e
//     a pessoa desaparece da listagem, então a confirmação é explícita.

// O rótulo é a única leitura de quem respondeu: a linha não traz mais essa marca.
// A ordem é do mais amplo para o mais específico, mas quem abre selecionado é
// "Não Respondeu" (`FILTRO_PADRAO`) — é a lista de trabalho, quem ainda falta
// responder. Quem respondeu não tem mais ação possível (nem edição) e desativado
// nunca vai responder, então os dois ficam fora dela e aparecem em "Todos".
const FILTROS: Array<{ value: ParticipanteFiltro; label: string }> = [
  { value: "todos", label: "Todos" },
  { value: "respondidos", label: "Respondeu" },
  { value: "pendentes", label: "Não Respondeu" },
];

const AJUDA_GHE_LARGURA = 320;

// Tooltip de ajuda do GHE. Sai do fluxo do formulário (portal + posição fixa)
// para ficar acima de tudo e não ser cortada pelo bloco de participantes.
function AjudaGhe() {
  const [posicao, setPosicao] = useState<{ top: number; left: number } | null>(null);

  const abrir = (alvo: HTMLElement) => {
    const rect = alvo.getBoundingClientRect();
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - AJUDA_GHE_LARGURA - 8));
    setPosicao({ top: rect.bottom + 8, left });
  };

  return (
    <>
      <button
        type="button"
        aria-label="Ajuda sobre o GHE"
        onMouseEnter={(event) => abrir(event.currentTarget)}
        onMouseLeave={() => setPosicao(null)}
        onFocus={(event) => abrir(event.currentTarget)}
        onBlur={() => setPosicao(null)}
        className="rounded-full text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <CircleHelp className="h-3.5 w-3.5" />
      </button>
      {posicao
        ? createPortal(
            <div
              role="tooltip"
              style={{ top: posicao.top, left: posicao.left, width: AJUDA_GHE_LARGURA }}
              className="pointer-events-none fixed z-[200] rounded-md border border-border bg-popover p-3 text-left text-xs text-popover-foreground shadow-md"
            >
              <p className="font-medium">Como preencher o GHE</p>
              <p className="mt-1 text-muted-foreground">
                Números e níveis separados por ponto, com uma letra opcional no fim. Maiúscula ou minúscula
                tanto faz.
              </p>
              <p className="mt-1 text-muted-foreground">
                Aceitos: <strong className="text-foreground">1</strong>,{" "}
                <strong className="text-foreground">01</strong>, <strong className="text-foreground">1.1</strong>,{" "}
                <strong className="text-foreground">1.A</strong>, <strong className="text-foreground">1.1A</strong>,{" "}
                <strong className="text-foreground">01.1.B</strong>.
              </p>
              <p className="mt-1 text-muted-foreground">
                Para um GHE novo, digite o código que quer criar.
              </p>
              <div className="mt-2 rounded border border-amber-500/40 bg-amber-500/10 p-2">
                <p className="font-medium">Atenção ao grafar</p>
                <p className="mt-0.5 text-muted-foreground">
                  Para usar um GHE que a empresa já tem, escreva igual ao cadastrado. Se a empresa tem o GHE{" "}
                  <strong className="text-foreground">1</strong>, digite <strong className="text-foreground">1</strong>:{" "}
                  <strong className="text-foreground">01</strong> criaria outro GHE.
                </p>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

const FILTRO_PADRAO: ParticipanteFiltro = "pendentes";

// Subfiltro de "Não Respondeu": quem já recebeu convite é cobrança de resposta;
// quem não recebeu ainda é disparo. Só aparece sob "Não Respondeu" — nos outros
// dois a distinção não muda nenhuma ação.
//
// Abre em "Todos", diferente do filtro de cima: entrar já recortado escondia
// parte da lista de trabalho sem o operador ter pedido, e o recorte que sobrava
// dependia de um dado que a API pode não informar. Quem quer o corte clica nele.
const FILTROS_ENVIO: Array<{ value: ParticipanteFiltroEnvio; label: string }> = [
  { value: "todos", label: "Todos" },
  { value: "receberam", label: "Receberam" },
  { value: "nao-receberam", label: "Não receberam" },
];

const FILTRO_ENVIO_PADRAO: ParticipanteFiltroEnvio = "todos";

// Mesmas opções das tabelas do dashboard. A listagem da API vem inteira, e uma
// pesquisa grande traz centenas de participantes para dentro de um painel que
// mostra uma dúzia — paginar aqui é o que evita montar tudo no DOM.
const PAGE_SIZE_OPTIONS = [25, 50, 100, 250];

function ParticipanteRow({
  item,
  podeGerenciar,
  onOpen,
  busy,
}: {
  item: ParticipanteListItem;
  podeGerenciar: boolean;
  onOpen: (kind: "edit" | "view") => void;
  busy: boolean;
}) {
  const bloqueioEdicao = motivoBloqueioEdicao(item);
  const contato = [item.email_preview, item.phone_preview].filter(Boolean).join(" · ");
  const lotacao = [
    item.ghe === null || item.ghe === undefined ? null : `GHE ${item.ghe}`,
    item.sector,
    item.role,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <li
      className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-md px-2.5 py-2 text-xs odd:bg-muted/20"
    >
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium text-foreground">{item.name || "(sem nome)"}</p>
        <p className="mt-0.5 truncate text-muted-foreground">
          {contato || "sem contato"}
          {item.document_preview ? ` · doc ${formatDocumento(item.document_preview)}` : ""}
        </p>
        {lotacao ? <p className="truncate text-muted-foreground">{lotacao}</p> : null}
      </div>
      {podeGerenciar ? (
        // Enviar não é mais ação da linha: o convite é oferecido logo depois de
        // salvar, quando o operador está com aquela pessoa em mente. Excluir
        // também não mora aqui — é destrutivo e vive dentro do modal de edição,
        // longe do clique de passagem. Sobra abrir o participante.
        //
        // Quem já respondeu não pode ser editado, mas os dados reais continuam
        // consultáveis: o botão só troca de modo.
        <div className="shrink-0">
          <BotaoAcao
            onClick={() => onOpen(bloqueioEdicao ? "view" : "edit")}
            disabled={busy}
            title={bloqueioEdicao ? `${bloqueioEdicao} Você ainda pode ver os dados.` : "Editar participante"}
            label={bloqueioEdicao ? "Ver participante" : "Editar participante"}
            Icone={bloqueioEdicao ? IdCard : Pencil}
          />
        </div>
      ) : null}
    </li>
  );
}

// Ação da linha: só o ícone. O rótulo em texto disputava largura com o nome e o
// contato, que é por onde o operador procura a pessoa — quadrado, a coluna também
// não fica serrilhada entre "Ver" e "Editar". O que o botão faz continua dito no
// title (mouse) e no aria-label (leitor de tela).
function BotaoAcao({
  onClick,
  disabled,
  title,
  label,
  Icone,
}: {
  onClick: () => void;
  disabled?: boolean;
  title?: string;
  label: string;
  Icone: LucideIcon;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={label}
      className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border text-foreground transition-colors disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 enabled:hover:bg-accent enabled:hover:text-accent-foreground"
    >
      <Icone className="h-3.5 w-3.5" />
    </button>
  );
}

const ROTULO_CANAL: Record<ParticipanteCanal, string> = { email: "e-mail", whatsapp: "WhatsApp" };

// O canal é "WhatsApp", mas o que falta no cadastro é o "celular" — dizer o nome do
// campo é o que diz ao operador o que ele tem que ir preencher.
const ROTULO_CONTATO: Record<ParticipanteCanal, string> = { email: "e-mail", whatsapp: "celular" };

// Canal não é mais escolha do operador: é consequência do campo preenchido —
// e-mail e celular seguem o contato (`canaisDeContato` monta o payload com a
// mesma regra). O QR Code segue o documento: quem se identifica na entrada é
// quem consegue usar o código. Ele não é canal para a API (não existe no enum do
// contrato) e não entra no payload.
const CANAIS_EXIBIDOS: Array<{
  id: string;
  rotulo: string;
  Icone: LucideIcon;
  campo: "document" | "email" | "phone";
  rotuloCampo: string;
}> = [
  { id: "qrcode", rotulo: "QR Code", Icone: QrCode, campo: "document", rotuloCampo: "CPF/Passaporte" },
  { id: "email", rotulo: "E-mail", Icone: Mail, campo: "email", rotuloCampo: "e-mail" },
  { id: "whatsapp", rotulo: "WhatsApp", Icone: MessageCircle, campo: "phone", rotuloCampo: "celular" },
];

// Overlay próprio em vez de reaproveitar o modal do card: o formulário nasce
// por cima dele e precisa engolir o Escape (senão fecharia o card inteiro e o
// operador perderia o que digitou).
//
// `aside` é o painel lateral do histórico. Ele abre à ESQUERDA e o par fica
// centrado, então o formulário desliza um pouco para a direita em vez de sair
// do lugar de uma vez — o operador vê de onde o painel nasceu. A largura do
// vão é que anima (não a posição do modal): assim o formulário acompanha por
// reflow e nada precisa ser posicionado em pixels.
function Overlay({
  children,
  onClose,
  aside,
}: {
  children: React.ReactNode;
  onClose: () => void;
  aside?: React.ReactNode;
}) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      onClose();
    };
    // Captura no window roda antes do listener de Escape do modal do card.
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [onClose]);

  // O último painel continua renderizado enquanto o vão se fecha: sem isto o
  // conteúdo sumiria no primeiro quadro e a animação de saída seria um card
  // vazio encolhendo. É o mesmo elemento na mesma posição da árvore, então
  // reabrir não é remontar.
  const [asideAnterior, setAsideAnterior] = useState(aside);
  useEffect(() => {
    if (aside) setAsideAnterior(aside);
  }, [aside]);

  const fecharNoFundo = (event: React.MouseEvent) => {
    event.stopPropagation();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4" onClick={fecharNoFundo}>
      {/* A faixa é sempre larga: com o vão fechado o formulário fica centrado
          exatamente onde estava antes de existir histórico.
          O `role="dialog"` fica AQUI, e não no formulário: `aria-modal` faz o
          leitor de tela ignorar tudo que está fora do diálogo, e com a marca no
          formulário o painel de histórico ficaria inaudível ao lado dele. Sobra
          faixa transparente nos flancos, que fecha como o fundo — é o mesmo
          gesto de sempre, só que agora ela é parte do diálogo. */}
      {/* Quem manda na altura é o FORMULÁRIO, e só ele. O painel lateral
          acompanha, nunca empurra: o conteúdo dele é posicionado em `absolute`
          (abaixo), então não entra no cálculo da altura da faixa — o
          `items-stretch` estica a coluna vazia dele até a altura que o
          formulário definiu, e o histórico rola por dentro disso.
          Com os dois em fluxo normal, um histórico comprido esticava o
          formulário junto e os campos ficavam espaçados no meio do nada. */}
      <div
        role="dialog"
        aria-modal="true"
        className="flex w-full max-w-[62rem] items-stretch justify-center"
        onClick={fecharNoFundo}
      >
        <div
          aria-hidden={!aside}
          className={cn(
            // `visibility` entra na transição junto com a largura: ela só vira
            // `hidden` no fim da animação (é propriedade discreta), então o
            // painel não some de uma vez ao fechar e, uma vez fechado, sai do
            // caminho do Tab — invisível mas focável seria pior que não animar.
            "relative shrink-0 overflow-hidden transition-[width,opacity,margin,visibility] duration-300 ease-out",
            aside ? "visible mr-3 w-[19rem] opacity-100" : "invisible w-0 opacity-0",
          )}
          onClick={(event) => event.stopPropagation()}
        >
          {/* `absolute` é o que tira o painel do cálculo de altura da faixa: ele
              passa a caber exatamente na altura que o formulário definiu, cresça
              o histórico o quanto crescer. A largura fica fixa em vez de seguir
              a do vão, senão o conteúdo se espremeria durante a animação em vez
              de deslizar para dentro. */}
          <div className="absolute inset-y-0 left-0 flex w-[19rem] flex-col rounded-lg border border-border bg-card p-4 shadow-lg">
            {asideAnterior}
          </div>
        </div>

        <div
          className="max-h-[85vh] min-w-0 flex-1 overflow-y-auto rounded-lg border border-border bg-card p-5 shadow-lg sm:max-w-2xl"
          onClick={(event) => event.stopPropagation()}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

function FieldError({ errors, field }: { errors: ParticipanteFieldError[]; field: string }) {
  const error = errors.find((item) => item.field === field);
  if (!error) return null;
  return <p className="mt-1 text-[11px] text-destructive">{error.message}</p>;
}

// Avisos ao vivo sob o próprio campo, junto do erro de validação: no rodapé do
// formulário o operador não relacionava o recado ao campo que acabou de esvaziar.
function AvisoCampo({ children }: { children: React.ReactNode }) {
  return (
    <p className="mt-1 flex items-start gap-1.5 text-[11px] text-muted-foreground">
      <TriangleAlert className="mt-0.5 h-3 w-3 shrink-0 text-amber-500" />
      {children}
    </p>
  );
}

// Campos que a API não apaga: esvaziar preserva o valor atual (string vazia é 422
// e não existe null para eles). Frase por campo em vez de montada por
// concordância: são cinco, e a lista fica legível.
const AVISO_NAO_LIMPAVEL: Record<string, string> = {
  name: "Não é possível remover o nome, apenas editá-lo.",
  document: "Não é possível remover o CPF/Passaporte, apenas editá-lo.",
  ghe: "Não é possível remover o GHE, apenas editá-lo.",
  sector: "Não é possível remover o setor, apenas editá-lo.",
  role: "Não é possível remover a função, apenas editá-la.",
};

// O oposto: e-mail e telefone aceitam null no PATCH, então aqui o campo em branco
// APAGA mesmo — o aviso é do que vai acontecer, não de um limite da API.
const AVISO_APAGADO: Record<string, string> = {
  email: "Ao salvar, o e-mail será apagado do cadastro.",
  phone: "Ao salvar, o telefone será apagado do cadastro.",
};

function AvisoCampoEsvaziado({
  naoLimpaveis = [],
  apagados = [],
  field,
}: {
  naoLimpaveis?: string[];
  apagados?: string[];
  field: string;
}) {
  const mensagem = naoLimpaveis.includes(field)
    ? AVISO_NAO_LIMPAVEL[field]
    : apagados.includes(field)
      ? AVISO_APAGADO[field]
      : null;
  return mensagem ? <AvisoCampo>{mensagem}</AvisoCampo> : null;
}

// "view" é o mesmo formulário só de leitura: quem já respondeu não pode ser
// editado, mas os dados reais (CPF, e-mail e celular sem máscara) continuam
// consultáveis por quem está na allowlist.
type FormMode =
  | { kind: "create" }
  | { kind: "edit"; item: ParticipanteListItem }
  | { kind: "view"; item: ParticipanteListItem };

function ParticipanteForm({
  cardId,
  mode,
  onClose,
  onSaved,
  onExcluir,
}: {
  cardId: string;
  mode: FormMode;
  onClose: () => void;
  // O salvo sobe junto do aviso: é dele que sai a oferta de convite logo depois.
  onSaved: (mensagem: string, salvo: DestinatarioEnvio, origem: "cadastro" | "edicao") => void;
  // Só na edição: excluir de dentro do formulário, onde o operador já está olhando
  // os dados da pessoa. Ausente no cadastro e no modo leitura.
  onExcluir?: () => void;
}) {
  const editing = mode.kind === "edit";
  const viewing = mode.kind === "view";
  const creating = mode.kind === "create";
  // Só quem já existe tem envio para explicar. Sai da listagem, que é quem carrega
  // `last_notification` — o GET unitário devolve o cadastro, não a situação.
  const causasEnvio = mode.kind === "create" ? [] : causasDeEnvio(mode.item);
  // Quem está em "Não receberam" por nunca ter recebido nada não tinha o que ler
  // aqui: sem notificação não há causa, e o silêncio parecia "está tudo certo"
  // justamente para quem falta disparar. Não é aviso de problema — é o estado
  // normal de quem acabou de ser importado —, então entra em cinza, sem triângulo.
  const semNenhumEnvio = mode.kind === "create" ? false : nuncaHouveEnvio(mode.item);
  // Indexado por canal para o badge saber se aquele canal tem pendência. A chave é
  // a string que a API mandou (`channel`), a mesma que o `id` de CANAIS_EXIBIDOS
  // usa em "email"/"whatsapp" — QR Code não tem notificação e nunca casa.
  const pendenciaPorCanal = new Map(causasEnvio.map((causa) => [causa.canal, causa]));
  const [values, setValues] = useState<ParticipanteFormValues>(EMPTY_PARTICIPANTE_FORM);
  // Dados reais vindos do GET unitário — base do diff do PATCH.
  const [original, setOriginal] = useState<Participante | null>(null);
  const [loading, setLoading] = useState(mode.kind !== "create");
  const [saving, setSaving] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<ParticipanteFieldError[]>([]);
  // Histórico fechado por padrão, inclusive para quem acabou de abrir alguém com
  // trilha: o formulário é o que o operador veio fazer, e o painel lateral custa
  // uma requisição a mais na API. Ele é pedido, não oferecido de saída.
  const [historicoAberto, setHistoricoAberto] = useState(false);

  useEffect(() => {
    if (mode.kind === "create") return;
    let cancelled = false;
    setLoading(true);
    // A listagem só traz máscara; sem o GET unitário o formulário abriria com
    // "j***@empresa.com" e salvaria isso como e-mail real.
    callApi<{ participante: Participante }>(
      `/api/participantes/${mode.item.id}?cardId=${encodeURIComponent(cardId)}`,
    ).then((result) => {
      if (cancelled) return;
      if (result.ok) {
        setOriginal(result.data.participante);
        setValues(formValuesFromParticipante(result.data.participante));
      } else {
        setErro(result.error);
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
    // Não depende de `mode` inteiro: o objeto é trocado sempre que a listagem
    // recarrega (para o aviso de canal pegar um `last_notification` mais novo),
    // e o cadastro em si não muda por isso — refazer este GET a cada recarga
    // reabriria "Carregando…" por cima do formulário sem necessidade.
  }, [cardId, mode.kind, mode.kind === "create" ? null : mode.item.id]);

  const set = <K extends keyof ParticipanteFormValues>(field: K, value: ParticipanteFormValues[K]) =>
    setValues((current) => ({ ...current, [field]: value }));

  // Avisos ao vivo, antes de salvar — e são opostos entre si:
  //  · naoLimpaveis: esvaziar não apaga (nome, documento, GHE, setor, função).
  //  · apagados: esvaziar APAGA (e-mail e telefone aceitam null no PATCH).
  const { naoLimpaveis, apagados } = useMemo(
    () =>
      original
        ? buildPatchPayload(original, values)
        : { naoLimpaveis: [] as string[], apagados: [] as string[] },
    [original, values],
  );
  // Só a edição avisa: no cadastro não há valor anterior para preservar nem apagar.
  const avisos = editing ? { naoLimpaveis, apagados } : { naoLimpaveis: [], apagados: [] };

  // `readOnly` em vez de `disabled`: o operador precisa poder selecionar e
  // copiar CPF, e-mail e celular de quem já respondeu. O tom apagado do campo
  // vem do `read-only:` do Input.
  const campoProps = { readOnly: viewing, className: "mt-1 h-9" };
  const rotuloProps = viewing ? { className: "text-muted-foreground" } : {};

  // GHE não é editável nesta primeira versão. Ele é o agrupamento em que o quórum
  // é medido: mover uma pessoa de GHE muda a meta mínima de dois grupos ao mesmo
  // tempo e, se ela já respondeu, remexe um número que já foi apurado. Continua
  // sendo pedido no cadastro, onde é obrigatório e ainda não há quórum contado.
  const gheProps = { readOnly: !creating, className: "mt-1 h-9" };
  const rotuloGheProps = creating ? {} : { className: "text-muted-foreground" };

  const submit = async () => {
    if (viewing) return;
    setErro(null);
    const errors = validateParticipanteForm(values, { mode: editing ? "edit" : "create" });
    if (errors.length) {
      setFieldErrors(errors);
      return;
    }
    setFieldErrors([]);
    setSaving(true);

    const result = editing && original
      ? await (async () => {
          const { payload } = buildPatchPayload(original, values);
          if (!Object.keys(payload).length) {
            return {
              ok: false as const,
              status: 400,
              error: naoLimpaveis.length
                ? "Só há campos esvaziados — a API não apaga campos, então não há o que salvar."
                : "Nenhuma alteração para salvar.",
              fieldErrors: [],
            };
          }
          // cardId vai junto porque a trilha de auditoria amarra a alteração ao
          // card da pesquisa; a API externa edita só por participante.
          return callApi<Participante>(
            `/api/participantes/${original.id}?cardId=${encodeURIComponent(cardId)}`,
            { method: "PATCH", body: JSON.stringify(payload) },
          );
        })()
      : await callApi<Participante>("/api/participantes", {
          method: "POST",
          body: JSON.stringify({ cardId, ...buildCreatePayload(values) }),
        });

    setSaving(false);
    if (!result.ok) {
      setErro(result.error);
      setFieldErrors(result.fieldErrors);
      return;
    }
    // Nome da resposta da API, não do formulário: é o estado pós-salvamento, então
    // sai certo mesmo quando foi o próprio nome que acabou de mudar.
    const nomeSalvo = String(result.data.name ?? "").trim();
    const acao = editing ? "atualizado com sucesso" : "cadastrado";
    // Quem salvou é quem sabe se aquela pessoa precisa de convite agora, e a tela
    // pergunta em seguida em vez de só avisar que nada foi disparado. Na edição a
    // contagem de envios vem da listagem (o PATCH não devolve o campo) — é ela que
    // decide entre "Enviar" e "Reenviar".
    onSaved(
      nomeSalvo ? `Participante ${nomeSalvo} ${acao}.` : `Participante ${acao}.`,
      destinatarioDoSalvo(result.data, {
        invitesSent: editing ? contagemEnvios(mode.item) : 0,
        notificacoes: editing ? notificacoesDe(mode.item) : [],
      }),
      editing ? "edicao" : "cadastro",
    );
  };

  // Só quem já existe tem histórico. No cadastro não há id para consultar, e o
  // primeiro evento da pessoa nasce do próprio salvamento.
  const participante = mode.kind === "create" ? null : mode.item;

  return (
    <Overlay
      // Com o histórico aberto, Escape e clique no fundo fecham SÓ ele. Fechar o
      // formulário junto jogaria fora o que o operador digitou por causa de um
      // gesto que ele deu para dispensar o painel lateral.
      onClose={historicoAberto ? () => setHistoricoAberto(false) : onClose}
      aside={
        historicoAberto && participante ? (
          <HistoricoParticipante
            cardId={cardId}
            participanteId={participante.id}
            nome={participante.name}
            onClose={() => setHistoricoAberto(false)}
          />
        ) : null
      }
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h4 className="text-base font-semibold">
            {viewing ? "Detalhes do participante" : editing ? "Editar participante" : "Novo participante"}
          </h4>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Pesquisa {cardId}
            {mode.kind === "create" ? "" : ` · ${mode.item.name || mode.item.id}`}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {/* Botão no cabeçalho além do link da última modificação: quem veio da
              importação em lote não tem essa linha (a trilha do painel está
              vazia) e ainda assim pode ter envio, falha e lembrete registrados
              do lado da API — sem o botão, o histórico dessa pessoa não teria
              porta de entrada. */}
          {participante ? (
            <Button
              variant="ghost"
              size="sm"
              className="h-8 gap-1.5 px-2 text-xs"
              aria-pressed={historicoAberto}
              onClick={() => setHistoricoAberto((atual) => !atual)}
            >
              <History className="h-3.5 w-3.5" />
              Atividades
            </Button>
          ) : null}
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Fechar formulário">
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {loading ? (
        <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Carregando dados do participante…
        </p>
      ) : (
        <>
          {mode.kind === "view" ? (
            <Alert className="mt-4">
              <AlertTitle className="text-xs">Somente leitura</AlertTitle>
              <AlertDescription>
                {motivoBloqueioEdicao(mode.item) ?? "Este participante não pode ser editado."}
              </AlertDescription>
            </Alert>
          ) : null}

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label htmlFor="participante-name" {...rotuloProps}>Nome{creating ? " *" : ""}</Label>
              <Input
                id="participante-name"
                {...campoProps}
                value={values.name}
                onChange={(event) => set("name", event.target.value)}
                placeholder="Insira o nome"
              />
              <FieldError errors={fieldErrors} field="name" />
              <AvisoCampoEsvaziado {...avisos} field="name" />
            </div>

            <div>
              <Label htmlFor="participante-email" {...rotuloProps}>E-mail</Label>
              <Input
                id="participante-email"
                type="email"
                {...campoProps}
                value={values.email}
                onChange={(event) => set("email", event.target.value)}
                placeholder="Insira o e-mail"
              />
              <FieldError errors={fieldErrors} field="email" />
              <AvisoCampoEsvaziado {...avisos} field="email" />
            </div>

            <div>
              <Label htmlFor="participante-phone" {...rotuloProps}>Celular</Label>
              {/* O DDI não é mais digitado: o operador escolhe o país (bandeira +
                  busca no seletor) e só digita o número local — a lib monta o
                  E.164 completo sozinha, para qualquer país, não só Brasil. */}
              <PhoneInput
                id="participante-phone"
                defaultCountry="BR"
                labels={ptBR}
                value={values.phone || undefined}
                onChange={(value) => set("phone", value ?? "")}
                readOnly={viewing}
                // Trava a digitação no tamanho máximo válido do país selecionado
                // (metadata do libphonenumber-js) em vez de deixar o operador
                // digitar dígitos a mais que a API vai recusar depois.
                limitMaxLength
                inputComponent={Input}
                numberInputProps={{
                  className:
                    "h-full flex-1 rounded-none border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0 focus-visible:ring-offset-0",
                }}
                className={cn(
                  "copsoq-phone-input mt-1 flex h-9 items-center rounded-md border border-input bg-background px-3 text-sm text-foreground",
                  "focus-within:outline-none focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-background",
                  viewing && "border-input/60 bg-muted/40 text-muted-foreground",
                )}
                placeholder="Insira o celular"
              />
              <FieldError errors={fieldErrors} field="phone" />
              <AvisoCampoEsvaziado {...avisos} field="phone" />
            </div>

            <div>
              <Label htmlFor="participante-document" {...rotuloProps}>CPF ou passaporte{viewing ? "" : " *"}</Label>
              <Input
                id="participante-document"
                {...campoProps}
                value={values.document}
                onChange={(event) => set("document", event.target.value)}
                placeholder="Insira o CPF ou passaporte"
              />
              <FieldError errors={fieldErrors} field="document" />
              <AvisoCampoEsvaziado {...avisos} field="document" />
            </div>

            <div>
              <div className="flex items-center gap-1">
                <Label htmlFor="participante-ghe" {...rotuloGheProps}>GHE{creating ? " *" : ""}</Label>
                {viewing ? null : <AjudaGhe />}
              </div>
              {/* Sem inputMode="numeric": o GHE aceita letra e ponto ("01.1.B"),
                  e o teclado numérico do celular não tem nem uma nem outra. */}
              <Input
                id="participante-ghe"
                {...gheProps}
                value={values.ghe}
                onChange={(event) => set("ghe", event.target.value)}
                placeholder="Insira o GHE"
              />
              <FieldError errors={fieldErrors} field="ghe" />
              <AvisoCampoEsvaziado {...avisos} field="ghe" />
            </div>

            <div>
              <Label htmlFor="participante-sector" {...rotuloProps}>Setor{creating ? " *" : ""}</Label>
              <Input
                id="participante-sector"
                {...campoProps}
                value={values.sector}
                onChange={(event) => set("sector", event.target.value)}
                placeholder="Insira o setor"
              />
              <FieldError errors={fieldErrors} field="sector" />
              <AvisoCampoEsvaziado {...avisos} field="sector" />
            </div>

            <div>
              <Label htmlFor="participante-role" {...rotuloProps}>Função{creating ? " *" : ""}</Label>
              <Input
                id="participante-role"
                {...campoProps}
                value={values.role}
                onChange={(event) => set("role", event.target.value)}
                placeholder="Insira a função"
              />
              <FieldError errors={fieldErrors} field="role" />
              <AvisoCampoEsvaziado {...avisos} field="role" />
            </div>

            <div className="sm:col-span-2">
              <Label {...rotuloProps}>Canais</Label>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {CANAIS_EXIBIDOS.map(({ id, rotulo, Icone, campo, rotuloCampo }) => {
                  const ativo = Boolean(values[campo].trim());
                  const pendencia = pendenciaPorCanal.get(id);
                  return (
                    <Badge
                      key={id}
                      variant={ativo ? "default" : "muted"}
                      className={cn(
                        "gap-1.5 py-1",
                        !ativo && "border-dashed opacity-70",
                        // Canal com pendência fica amarelo, no mesmo amarelo do
                        // triângulo do aviso logo abaixo: é o que amarra o "não
                        // chegou" ao canal de que ele fala, sem obrigar o operador
                        // a ler as duas linhas para ligar uma na outra. Vem depois
                        // no cn porque twMerge deixa o último ganhar da variante.
                        pendencia && "border-amber-500/40 bg-amber-500/10 text-amber-500",
                      )}
                      title={
                        pendencia
                          ? `Último envio não chegou: ${pendencia.causa}.${pendencia.acao ? ` ${pendencia.acao}` : ""}`
                          : ativo
                            ? `Ativo — ${rotuloCampo} preenchido.`
                            : `Inativo — preencha o ${rotuloCampo}.`
                      }
                    >
                      <Icone className="h-3 w-3" />
                      {rotulo}
                    </Badge>
                  );
                })}
              </div>
              {/* Por que o último envio não chegou, por canal — aqui, e não na
                  linha da listagem: quem abriu esta tela é quem vai fazer algo a
                  respeito, e o campo que precisa de correção está a dois dedos do
                  aviso. O que fazer vem junto, porque "endereço inexistente" e
                  "caixa indisponível" pedem coisas opostas (corrigir o cadastro
                  contra esperar e reenviar). */}
              {semNenhumEnvio ? (
                <p className="mt-1.5 text-[11px] text-muted-foreground">
                  Nunca foi realizado um envio para este colaborador.
                </p>
              ) : null}

              {causasEnvio.map(({ canal, rotuloCanal, causa, acao }) => (
                <AvisoCampo key={canal}>
                  <span>
                    Último envio por <span className="font-medium text-foreground">{rotuloCanal}</span> não chegou:{" "}
                    {causa}.{acao ? ` ${acao}` : ""}
                  </span>
                </AvisoCampo>
              ))}

              {/* A API ainda pode reclamar de canal (ex.: 422 com loc "channels"),
                  e o erro não teria onde aparecer se este ponto saísse. */}
              <FieldError errors={fieldErrors} field="channels" />
            </div>
          </div>

          {erro ? (
            <Alert variant="destructive" className="mt-3">
              {erro}
            </Alert>
          ) : null}

          {/* A linha "Última modificação: …" saiu daqui. Ela dizia um evento —
              o último — e o painel de Histórico diz todos, com quem, quando e
              por qual canal; mantê-la era repetir o topo da lista num rodapé,
              com a desvantagem de só enxergar a nossa trilha. O botão no
              cabeçalho é a porta única. */}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            {/* Sem destaque de propósito: exclusão é definitiva e não é o que o
                operador vem fazer aqui. Texto simples à esquerda, longe dos botões
                de salvar — e a confirmação por frase digitada vem depois. */}
            {editing && onExcluir ? (
              <button
                type="button"
                onClick={onExcluir}
                disabled={saving}
                className="text-[11px] text-muted-foreground underline-offset-2 transition-colors hover:text-destructive hover:underline disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive/40"
              >
                Excluir participante
              </button>
            ) : (
              <span />
            )}

            <div className="flex gap-2">
              {viewing ? (
                <Button size="sm" onClick={onClose}>
                  Fechar
                </Button>
              ) : (
                <>
                  <Button variant="ghost" size="sm" onClick={onClose} disabled={saving}>
                    Cancelar
                  </Button>
                  <Button size="sm" onClick={submit} disabled={saving}>
                    {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                    {editing ? "Salvar alterações" : "Cadastrar"}
                  </Button>
                </>
              )}
            </div>
          </div>
        </>
      )}
    </Overlay>
  );
}

// Envio por participante, com o canal escolhido a dedo: quem não lê e-mail
// recebe só WhatsApp, e vice-versa. Duas etapas de propósito — escolher canal e
// confirmar o disparo são decisões diferentes, e disparo não tem desfazer.
// Quem o envio precisa conhecer. Não é o item da listagem de propósito: o
// participante recém-cadastrado também é destinatário válido, e ele vem do POST
// (contato real, sem máscara) em vez da listagem mascarada.
type DestinatarioEnvio = {
  id: string;
  name: string | null;
  email_preview: string | null;
  phone_preview: string | null;
  invites_sent?: number | null;
  // Vem junto porque é o que diz se algum canal recusou o último envio: o aviso do
  // modal sai daqui, e o PATCH não devolve o campo — quem sabe é a listagem.
  last_notification?: ParticipanteNotificacao[] | null;
  // `canais_habilitados` do cadastro. O `channel` do reenvio **só restringe, nunca
  // amplia**: pedir um canal fora desta lista é 422 na API. Interseccionar antes de
  // montar as caixas é o que troca um erro incompreensível por uma caixa que
  // simplesmente não aparece, com o motivo escrito.
  channels?: ParticipanteCanal[] | null;
};

// Da resposta do POST/PATCH para o envio: o contato real faz o papel do preview,
// já com o que acabou de ser salvo. A contagem de envios vem de fora — no cadastro
// é zero por definição, na edição é a que a listagem conhecia.
function destinatarioDoSalvo(
  salvo: Participante,
  { invitesSent, notificacoes }: { invitesSent: number | null; notificacoes: ParticipanteNotificacao[] | null },
): DestinatarioEnvio {
  return {
    id: salvo.id,
    name: salvo.name,
    email_preview: salvo.email,
    phone_preview: salvo.phone,
    invites_sent: invitesSent,
    last_notification: notificacoes,
    // Do próprio POST/PATCH: é o estado pós-salvamento, então já reflete o canal
    // que acabou de ser ligado ou desligado por causa do contato.
    channels: salvo.channels,
  };
}

// Um disparo só, para os dois verbos, pela rota publicada:
// `POST /participantes/{card}/reenvio?participant_id=[&channel=]`. A palavra muda
// ("Enviar" contra "Reenviar", por `invites_sent`), a rota não.
//
// O `?channel=` é o que permitiu isso. Antes o endpoint mandava para todos os
// canais habilitados e não havia como respeitar a escolha do operador, então o
// disparo saía pela rota provisória `/participante/{id}/enviar {channels}` — que
// nunca teve contrato publicado. Com a restrição por canal, a rota publicada faz as
// duas coisas, e o evento na trilha da API sai tipado como
// NOTIFICATION_RESEND_INDIVIDUAL em vez de se confundir com disparo de sistema.
//
// Duas garantias vêm da API e a tela não pode contrariar:
//  · **Só restringe, nunca amplia.** `channel` tem de estar entre os habilitados —
//    daí a interseção com `item.channels` antes de montar as caixas.
//  · **O canal não escolhido não vira NOT_SENT.** Ele não foi recusado, não foi
//    pedido. Então o aviso de causa ao lado dos canais não passa a acusar falha
//    num canal que o operador deixou de fora de propósito.
function EnvioModal({
  cardId,
  item,
  origem,
  onClose,
  onEnviado,
  onDesatualizado,
}: {
  cardId: string;
  item: DestinatarioEnvio;
  // De onde o modal foi aberto. Só existe quando veio de um salvamento, e é o que
  // dá o contexto que a tela intermediária dava antes: o cadastro foi gravado e
  // nada foi disparado por causa disso.
  origem?: "cadastro" | "edicao";
  onClose: () => void;
  onEnviado: (mensagem: string) => void;
  // 404/409 do individual dizem que a listagem do painel está velha (o
  // participante saiu da avaliação, respondeu ou foi desativado enquanto a tela
  // estava aberta). Recarregar é a reação certa — o operador não tem o que
  // corrigir, o dado mudou embaixo dele.
  onDesatualizado: () => void;
}) {
  // Todo canal com contato entra, inclusive o que recusou o último envio: a recusa
  // é do contato que estava lá naquela hora, e quem chegou aqui pode ter acabado de
  // corrigi-lo. O aviso abaixo conta o que aconteceu; marcar ou não é do operador.
  const comContato = canaisDisponiveis(item);
  // Habilitados do cadastro. Ausente = a resposta não trouxe o campo; aí não
  // restringimos nada, porque inventar restrição esconderia canal que funciona.
  const habilitados = item.channels ?? PARTICIPANTE_CANAIS;
  const disponiveis = comContato.filter((canal) => habilitados.includes(canal));
  const recusados = canaisComRecusa(item);
  // Todos os canais disponíveis marcados: é o caso mais comum, e desmarcar é
  // mais rápido do que procurar o que marcar.
  const [canais, setCanais] = useState<ParticipanteCanal[]>(disponiveis);
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const envios = contagemEnvios(item);
  const reenvio = (envios ?? 0) > 0;
  const nome = item.name?.trim() || "este participante";
  const salvo = origem === "cadastro" ? "cadastrado" : origem === "edicao" ? "atualizado" : null;
  // Quem tem só e-mail vê uma caixa, e "pelos canais abaixo" prometia uma lista que
  // não existe. Sem canal nenhum a oração sai inteira: não há o que apontar, e o
  // motivo aparece logo abaixo, no lugar das caixas.
  const referenciaAosCanais =
    disponiveis.length === 1 ? " pelo canal abaixo" : disponiveis.length > 1 ? " pelos canais abaixo" : "";
  const escolhidos = disponiveis.filter((canal) => canais.includes(canal));
  const descricaoCanais = escolhidos.map((canal) => ROTULO_CANAL[canal]).join(" e ");
  // Diz em palavras o que as caixas marcadas significam: quem desmarcou um canal
  // sem perceber lê aqui que o outro não vai receber nada. Canal que nem chegou a
  // ser opção entra na mesma frase, com o motivo — a caixa ausente não se explica.
  const rotulos = escolhidos.map((canal) => ROTULO_CANAL[canal]);
  // Canal que não é opção tem duas causas diferentes, e dizer a errada manda o
  // operador preencher um campo que já está preenchido: falta de contato pede
  // cadastro, canal desligado pede ligar o canal.
  const semContato = PARTICIPANTE_CANAIS.filter((canal) => !comContato.includes(canal)).map(
    (canal) => ROTULO_CONTATO[canal],
  );
  const desligados = comContato.filter((canal) => !habilitados.includes(canal)).map((canal) => ROTULO_CANAL[canal]);
  const faltas = [
    semContato.length ? `não há ${semContato.join(" nem ")} cadastrado` : "",
    desligados.length ? `${desligados.join(" e ")} não está habilitado no cadastro` : "",
  ].filter(Boolean);
  const motivoDaFalta = faltas.length ? ` — ${faltas.join("; ")}` : "";
  // Lembrete discreto, não alerta: o canal continua marcável, e a causa detalhada
  // já foi dita no formulário de onde o operador acabou de vir. Aqui basta que ele
  // não mande às cegas para um canal que falhou. Genérico de propósito — nomear a
  // recusa exigiria repetir o que a tela anterior já explicou.
  //
  // Um período por lista de canais, não por canal: com os dois recusados, repetir a
  // segunda oração daria duas frases quase iguais, colada uma na outra.
  const canaisRecusados = recusados.map(({ canal }) => ROTULO_CANAL[canal]);
  const avisoRecusa = canaisRecusados.length
    ? `No último envio por ${canaisRecusados.join(" e por ")}, houve um problema. Se o contato não mudou desde então, o envio poderá falhar de novo.`
    : "";
  const efeitoDaEscolha = !rotulos.length
    ? "Marque pelo menos um canal para enviar."
    : rotulos.length === 1
      ? `Desse modo você enviará somente por ${rotulos[0]}${motivoDaFalta}.`
      : `Desse modo você enviará tanto por ${rotulos.slice(0, -1).join(", ")} quanto por ${rotulos.at(-1)}.`;

  const toggle = (canal: ParticipanteCanal) =>
    setCanais((atual) => (atual.includes(canal) ? atual.filter((item) => item !== canal) : [...atual, canal]));

  // Elegibilidade só existe para o reenvio, e é consulta pura: não dispara nada.
  // Pergunta antes de oferecer porque a recusa vem com o motivo da PESSOA ("Este
  // participante já respondeu à pesquisa."), que é melhor do que descobrir no
  // 409 depois de clicar em confirmar.
  const [elegibilidade, setElegibilidade] = useState<
    { elegivel: true; total_destinatarios: number } | { elegivel: false; descricao: string | null } | null
  >(null);

  useEffect(() => {
    if (!reenvio) return;
    let ativo = true;
    void (async () => {
      const result = await callApi<
        { elegivel: true; total_destinatarios: number } | { elegivel: false; descricao: string | null }
      >(`/api/participantes/${item.id}/reenvio?cardId=${encodeURIComponent(cardId)}`);
      if (!ativo) return;
      if (result.ok) {
        setElegibilidade(result.data);
        return;
      }
      setErro(result.error);
      // 404/409 aqui dizem que a listagem do painel está velha: a pessoa saiu da
      // avaliação, respondeu ou foi desativada enquanto a tela estava aberta.
      // Recarregar é a reação — o operador não tem o que corrigir.
      if (result.status === 404 || result.status === 409) onDesatualizado();
    })();
    return () => {
      ativo = false;
    };
  }, [reenvio, item.id, cardId, onDesatualizado]);

  // Enquanto a consulta não volta, confirmar fica fora: oferecer o disparo sem
  // saber se a pessoa pode receber é o que o GET existe para evitar.
  const podeReenviar = elegibilidade?.elegivel === true;

  const enviar = async () => {
    setErro(null);
    setEnviando(true);
    // `canal` só quando há restrição de fato: um canal escolhido entre vários.
    // Tudo marcado manda sem o param, que é o padrão da API ("todos os
    // habilitados") — pedir uma restrição que não restringe nada só abriria caminho
    // para um 422 inútil se o cadastro discordar do preview.
    const canal = escolhidos.length === 1 && disponiveis.length > 1 ? escolhidos[0] : null;
    const result = await callApi<{ enviados_para?: number | null }>(
      `/api/participantes/${item.id}/reenvio`,
      { method: "POST", body: JSON.stringify({ cardId, canal }) },
    );
    setEnviando(false);
    if (!result.ok) {
      setErro(result.error);
      setConfirmando(false);
      // 404/409 (o dado mudou embaixo do operador) e o 422 de canal não habilitado
      // (o cadastro mudou desde que a tela carregou) pedem a mesma coisa: lista
      // nova. Nenhum dos três é retentável como está.
      if ([404, 409, 422].includes(result.status)) onDesatualizado();
      return;
    }
    onEnviado(
      reenvio
        ? `Pesquisa reenviada para ${nome} por ${descricaoCanais}.`
        : `Pesquisa enviada para ${nome} por ${descricaoCanais}.`,
    );
  };

  return (
    <Overlay onClose={onClose}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h4 className="text-base font-semibold">{reenvio ? "Reenviar a pesquisa" : "Enviar a pesquisa"}</h4>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {item.name || item.id} · pesquisa {cardId}
          </p>
        </div>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Fechar envio">
          <X className="h-4 w-4" />
        </Button>
      </div>

      {/* Abre logo depois de salvar: a linha confirma que o cadastro está gravado e
          faz a pergunta que a tela removida fazia. Sem ela o modal pareceria
          consequência do salvamento, em vez de uma decisão separada. */}
      {salvo ? (
        <p className="mt-3 text-sm text-muted-foreground">
          {nome} foi {salvo} — deseja {reenvio ? "reenviar" : "enviar"} a pesquisa individualmente para o colaborador
          {referenciaAosCanais}?
        </p>
      ) : null}

      {/* Elegibilidade só existe no reenvio, e é porteira: se a API já recusa esta
          pessoa, o motivo aparece aqui em vez de o operador escolher canal, clicar
          em confirmar e levar um 409. Fica acima das caixas porque vale para todas. */}
      {reenvio && !confirmando ? (
        elegibilidade === null ? (
          <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Conferindo se esta pessoa pode receber…
          </p>
        ) : elegibilidade.elegivel ? null : (
          <Alert variant="warning" className="mt-3">
            {elegibilidade.descricao ?? "Esta pessoa não está elegível para o reenvio agora."}
          </Alert>
        )
      ) : null}

      {confirmando ? (
        <Alert variant="warning" className="mt-4">
          <AlertTitle className="text-xs">Confirmar envio</AlertTitle>
          <AlertDescription>
            {reenvio
              ? `A pesquisa será reenviada agora para ${nome} por ${descricaoCanais}. Não há como desfazer um envio.`
              : `A pesquisa será enviada agora para ${nome} por ${descricaoCanais}. Não há como desfazer um envio.`}
          </AlertDescription>
        </Alert>
      ) : (
        <div className="mt-4">
          <Label>{disponiveis.length === 1 ? "Canal do envio" : "Canais do envio"}</Label>
          {/* Zero canal é beco sem saída se não for explicado: não há caixa para
              marcar, e "marque pelo menos um" não diz o que fazer. Este caso era da
              tela intermediária, e voltou para cá com ela. */}
          {!disponiveis.length ? (
            <p className="mt-1.5 text-sm text-muted-foreground">
              Não há canal para enviar{motivoDaFalta}. Feche, preencha o contato no cadastro e mande daqui.
            </p>
          ) : null}
          <div className="mt-1.5 flex flex-wrap gap-4">
            {disponiveis.map((canal) => (
              <label key={canal} className="inline-flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={canais.includes(canal)}
                  onChange={() => toggle(canal)}
                  className="h-4 w-4 rounded border-input text-primary focus-visible:ring-2 focus-visible:ring-ring"
                />
                {canal === "email" ? "E-mail" : "WhatsApp"}
                <span className="text-[11px] text-muted-foreground">
                  {canal === "email" ? item.email_preview : item.phone_preview}
                </span>
              </label>
            ))}
          </div>
          {/* Só quando há caixa para marcar: sem canal nenhum, "marque pelo menos
              um" contradiria a linha acima, que já disse que não há o que marcar. */}
          {disponiveis.length ? (
            <p className={cn("mt-2.5 text-xs", rotulos.length ? "text-foreground" : "text-muted-foreground")}>
              {efeitoDaEscolha}
            </p>
          ) : null}

          {/* Abaixo do "desse modo…" e menor que ele: é ressalva, não obstáculo. Um
              Alert aqui gritava mais que a própria escolha de canal, que é o que o
              operador vem fazer nesta tela. */}
          {avisoRecusa ? <p className="mt-1.5 text-[11px] text-muted-foreground">{avisoRecusa}</p> : null}
        </div>
      )}

      {erro ? (
        <Alert variant="destructive" className="mt-3">
          {erro}
        </Alert>
      ) : null}

      <div className="mt-4 flex justify-end gap-2">
        {confirmando ? (
          <>
            <Button variant="ghost" size="sm" onClick={() => setConfirmando(false)} disabled={enviando}>
              Voltar
            </Button>
            <Button size="sm" onClick={() => void enviar()} disabled={enviando}>
              {enviando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              Confirmar envio
            </Button>
          </>
        ) : (
          <>
            {/* "Agora não", e não "Cancelar": não há o que cancelar — o cadastro já
                está salvo, e sair daqui só recusa o disparo. "Cancelar" sugeria
                desfazer o salvamento, que é o oposto do que acontece. */}
            <Button variant="ghost" size="sm" onClick={onClose}>
              Agora não
            </Button>
            <Button
              size="sm"
              onClick={() => setConfirmando(true)}
              // No reenvio a elegibilidade da API é condição extra, não substituta:
              // precisa de canal marcado E de a API aceitar a pessoa.
              disabled={!escolhidos.length || (reenvio && !podeReenviar)}
            >
              <Send className="h-3.5 w-3.5" />
              {reenvio ? "Reenviar" : "Enviar"}
            </Button>
          </>
        )}
      </div>
    </Overlay>
  );
}

// Exclusão é a desativação da API: a pessoa sai da campanha, do quórum e da
// listagem do painel. Não existe endpoint de reativar, então a confirmação diz
// isso em vez de sugerir que dá para voltar atrás.
function ExclusaoModal({
  item,
  onClose,
  onExcluido,
}: {
  item: ParticipanteListItem;
  onClose: () => void;
  onExcluido: (mensagem: string) => void;
}) {
  const [excluindo, setExcluindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [confirmacao, setConfirmacao] = useState("");
  const nome = item.name?.trim() || "este participante";
  // Frase digitada em vez de um segundo clique: exclusão é definitiva e o clique
  // duplo é fácil de dar sem ler. Quem não tem nome cadastrado digita "EXCLUIR" —
  // o UUID seria impossível de conferir de olho.
  const frase = item.name?.trim() || "EXCLUIR";
  // Comparação exata (só o entorno em branco é ignorado): a frase está na tela
  // para ser copiada, e afrouxar acento ou caixa devolveria o gesto automático.
  const confere = confirmacao.trim() === frase;

  const excluir = async () => {
    if (!confere) return;
    setErro(null);
    setExcluindo(true);
    const result = await callApi<unknown>(`/api/participantes/${item.id}/desativar`, { method: "POST" });
    setExcluindo(false);
    if (!result.ok) {
      setErro(result.error);
      return;
    }
    onExcluido(`Participante ${nome} excluído.`);
  };

  return (
    <Overlay onClose={onClose}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h4 className="text-base font-semibold">Excluir participante</h4>
          <p className="mt-0.5 text-xs text-muted-foreground">{item.name || item.id}</p>
        </div>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Fechar exclusão">
          <X className="h-4 w-4" />
        </Button>
      </div>

      <p className="mt-4 text-xs text-muted-foreground">
        Definitivo: sai da lista, deixa de contar no quórum e não recebe mais disparo.
      </p>

      <div className="mt-3">
        <Label htmlFor="confirmacao-exclusao">
          Para confirmar, digite <span className="font-semibold text-destructive">{frase}</span>
        </Label>
        <Input
          id="confirmacao-exclusao"
          className="mt-1 h-9"
          value={confirmacao}
          onChange={(event) => setConfirmacao(event.target.value)}
          autoComplete="off"
          autoFocus
          aria-describedby="confirmacao-exclusao-ajuda"
        />
        <p id="confirmacao-exclusao-ajuda" className="mt-1 text-[11px] text-muted-foreground">
          Exatamente como está escrito acima.
        </p>
      </div>

      {erro ? (
        <Alert variant="destructive" className="mt-3">
          {erro}
        </Alert>
      ) : null}

      <div className="mt-4 flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onClose} disabled={excluindo}>
          Cancelar
        </Button>
        <Button size="sm" variant="destructive" onClick={() => void excluir()} disabled={excluindo || !confere}>
          {excluindo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
          Excluir participante
        </Button>
      </div>
    </Overlay>
  );
}

export function ParticipantesPanel({ cardId, alwaysOpen = false }: { cardId: string; alwaysOpen?: boolean }) {
  // Carrega só quando o operador abre: a API devolve a lista inteira de uma vez e
  // não faz sentido puxá-la para toda demanda que o modal expande sozinho.
  // Na rota dedicada (`alwaysOpen`) o card já é o assunto da tela, então abre
  // direto e o cabeçalho vira só resumo.
  const [open, setOpen] = useState(alwaysOpen);
  const [items, setItems] = useState<ParticipanteListItem[] | null>(null);
  const [podeGerenciar, setPodeGerenciar] = useState(false);
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // O aviso de sucesso guarda um id além do texto: dois avisos iguais em sequência
  // (reenviar para a mesma pessoa) precisam reiniciar a contagem dos 10s, e só o
  // texto não muda de valor para o efeito perceber.
  const [aviso, setAviso] = useState<{ id: number; texto: string } | null>(null);
  const avisoSeq = useRef(0);
  const mostrarAviso = useCallback((texto: string) => {
    setAviso({ id: ++avisoSeq.current, texto });
  }, []);

  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<ParticipanteFiltro>(FILTRO_PADRAO);
  const [envio, setEnvio] = useState<ParticipanteFiltroEnvio>(FILTRO_ENVIO_PADRAO);
  const [form, setForm] = useState<FormMode | null>(null);
  const [acao, setAcao] = useState<
    // `origem` só existe quando o envio foi aberto por um salvamento — é o que
    // deixa o modal dizer "acabou de ser atualizado" em vez de aparecer do nada.
    | { kind: "enviar"; item: DestinatarioEnvio; origem?: "cadastro" | "edicao" }
    | { kind: "excluir"; item: ParticipanteListItem }
    | null
  >(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZE_OPTIONS[0]!);

  const requestSeq = useRef(0);

  const carregar = useCallback(async () => {
    const seq = ++requestSeq.current;
    setLoading(true);
    setErro(null);
    const result = await callApi<{
      participantes: ParticipanteListItem[];
      podeGerenciar: boolean;
    }>(`/api/participantes?cardId=${encodeURIComponent(cardId)}`);
    if (seq !== requestSeq.current) return;
    if (result.ok) {
      setItems(result.data.participantes);
      setPodeGerenciar(Boolean(result.data.podeGerenciar));
    } else {
      setErro(result.error);
    }
    setLoading(false);
  }, [cardId]);

  useEffect(() => {
    if (!open || items !== null) return;
    void carregar();
  }, [open, items, carregar]);

  // Mantém o formulário aberto olhando para o item mais recente da listagem —
  // sem isto, `form.item` fica congelado no retrato de quando o modal abriu e o
  // aviso de canal (que lê `last_notification` dali) nunca pega uma falha que a
  // API só confirmou depois, via webhook, mesmo com a `carregar()` do onOpen.
  useEffect(() => {
    if (!items || !form || form.kind === "create") return;
    const fresco = items.find((candidato) => candidato.id === form.item.id);
    if (fresco && fresco !== form.item) {
      setForm({ kind: form.kind, item: fresco });
    }
  }, [items, form]);

  const resumo = useMemo(() => resumoParticipantes(items ?? []), [items]);
  // Enquanto a API não informar o envio, o recorte esvaziaria a lista sem
  // explicação — os botões ficam desabilitados e o padrão cai em "Todos". Quando
  // o dado chegar, "Não receberam" passa a valer sozinho.
  const envioDisponivel = useMemo(() => envioConhecido(items ?? []), [items]);
  const envioAtivo = envioDisponivel ? envio : "todos";
  const visiveis = useMemo(
    () => filterParticipantes(items ?? [], { busca, filtro, envio: envioAtivo }),
    [items, busca, filtro, envioAtivo],
  );

  // A paginação só aparece quando há mais do que uma página do menor tamanho:
  // pesquisa pequena continua listando tudo, sem controle inútil na tela.
  const paginado = visiveis.length > PAGE_SIZE_OPTIONS[0]!;
  const totalPages = paginado ? Math.max(1, Math.ceil(visiveis.length / pageSize)) : 1;
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const pageStartIndex = paginado ? (safeCurrentPage - 1) * pageSize : 0;
  const pageItems = useMemo(
    () => (paginado ? visiveis.slice(pageStartIndex, pageStartIndex + pageSize) : visiveis),
    [paginado, visiveis, pageStartIndex, pageSize],
  );

  // Aviso de sucesso é confirmação, não estado: depois de 10s já foi lido e virou
  // ruído acima da lista. O X continua ali para quem quer fechar antes.
  useEffect(() => {
    if (!aviso) return;
    const timer = setTimeout(() => setAviso(null), 10_000);
    return () => clearTimeout(timer);
  }, [aviso]);

  // Buscar, trocar de filtro, mudar o tamanho da página ou trocar de pesquisa
  // devolve o operador para a primeira página. Recarregar a lista, não: editar,
  // excluir ou enviar convite refaz `items`, e voltar para a página 1 a cada
  // salvamento perde o lugar de quem está trabalhando na página 4.
  useEffect(() => {
    setCurrentPage(1);
  }, [busca, filtro, envioAtivo, pageSize, cardId]);

  const cabecalho = (
    <>
      <Users className="h-3.5 w-3.5" />
      Participantes
      {items ? (
        <span className="font-normal normal-case tracking-normal">
          {resumo.total} · {resumo.respondidos} responderam
        </span>
      ) : null}
      {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
    </>
  );

  // Erro próprio do download: o `erro` da listagem tem um "Tentar novamente" que
  // recarrega a lista, e só aparece com o painel aberto — o botão fica no cabeçalho.
  const [baixando, setBaixando] = useState(false);
  const [erroDownload, setErroDownload] = useState<string | null>(null);
  const baixar = async () => {
    if (!items) return;
    setBaixando(true);
    setErroDownload(null);
    try {
      await baixarParticipantesXlsx(items, cardId);
    } catch {
      setErroDownload("Não foi possível gerar a planilha de participantes.");
    } finally {
      setBaixando(false);
    }
  };

  const botaoDownload = items?.some((item) => item.active) ? (
    <button
      type="button"
      onClick={() => void baixar()}
      disabled={baixando}
      title="Baixar participantes (.xlsx)"
      aria-label="Baixar participantes em planilha"
      className="mr-2 rounded p-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:opacity-50"
    >
      {baixando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
    </button>
  ) : null;

  return (
    // `zoom` só neste painel (e nos modais, que nascem dentro dele): a lista foi
    // desenhada em text-xs/11px e fica pequena demais para trabalhar. Escala junto
    // o que está cravado em px, que um `font-size` não pegaria, e o layout reflui
    // — diferente de `transform: scale`, que borraria o texto.
    <div className={cn("rounded-md border border-border bg-card [zoom:1.25]", !alwaysOpen && "mt-3")}>
      <div className="flex items-center">
        {alwaysOpen ? (
          <div className="flex flex-1 items-center gap-2 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {cabecalho}
          </div>
        ) : (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((current) => !current)}
            className="flex flex-1 items-center gap-2 px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            {cabecalho}
            <ChevronDown className={cn("ml-auto h-3.5 w-3.5 transition-transform", open && "rotate-180")} />
          </button>
        )}
        {botaoDownload}
      </div>

      {erroDownload ? (
        <div className="px-3 pb-2">
          <Alert variant="destructive" className="text-xs">
            {erroDownload}
          </Alert>
          <button
            type="button"
            onClick={() => void baixar()}
            disabled={baixando}
            className="mt-1.5 text-[11px] font-medium text-primary underline underline-offset-2 hover:no-underline disabled:opacity-50"
          >
            Tentar novamente
          </button>
        </div>
      ) : null}

      {open ? (
        <div className="border-t border-border px-3 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[180px] flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={busca}
                onChange={(event) => setBusca(event.target.value)}
                placeholder="Buscar por nome, setor, função…"
                className="h-8 pl-8 text-xs"
                aria-label="Buscar participante"
              />
            </div>
            <div role="group" aria-label="Filtro" className="inline-flex rounded-md border border-border bg-muted/40 p-0.5">
              {FILTROS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={filtro === option.value}
                  onClick={() => {
                    setFiltro(option.value);
                    // Subfiltro é de "Não Respondeu": trocar o filtro de cima devolve
                    // ao padrão, senão um recorte escolhido antes voltaria valendo
                    // sozinho — inclusive ao reentrar em "Não Respondeu".
                    setEnvio(FILTRO_ENVIO_PADRAO);
                  }}
                  className={cn(
                    "rounded px-2 py-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                    // Mesmo realce do canal ativo (Badge "default"): fundo primário
                    // suave com borda e texto na cor primária. É o vocabulário de
                    // "ligado" que o painel já usa.
                    filtro === option.value
                      ? "bg-primary/10 font-semibold text-primary ring-1 ring-inset ring-primary/40"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
            {podeGerenciar ? (
              <Button size="sm" className="h-8 text-xs" onClick={() => setForm({ kind: "create" })}>
                <Plus className="h-3.5 w-3.5" />
                Adicionar
              </Button>
            ) : null}
          </div>

          {filtro === "pendentes" ? (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
              <span>Convite:</span>
              <div
                role="group"
                aria-label="Filtro de envio do convite"
                title={envioDisponivel ? undefined : "A API ainda não informa se o convite foi recebido."}
                className="inline-flex rounded-md border border-border bg-muted/40 p-0.5"
              >
                {FILTROS_ENVIO.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={envioAtivo === option.value}
                    disabled={!envioDisponivel && option.value !== "todos"}
                    onClick={() => setEnvio(option.value)}
                    className={cn(
                      "rounded px-2 py-1 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-40",
                      envioAtivo === option.value
                        ? "bg-primary/10 font-semibold text-primary ring-1 ring-inset ring-primary/40"
                        : "text-muted-foreground enabled:hover:text-foreground",
                    )}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {aviso ? (
            <Alert className="mt-3 flex items-start justify-between gap-2">
              <span className="text-xs">{aviso.texto}</span>
              <button
                type="button"
                onClick={() => setAviso(null)}
                aria-label="Fechar aviso"
                className="shrink-0 text-primary/70 hover:text-primary"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </Alert>
          ) : null}

          {erro ? (
            <div className="mt-3">
              <Alert variant="destructive" className="text-xs">
                {erro}
              </Alert>
              <button
                type="button"
                onClick={() => void carregar()}
                className="mt-1.5 text-[11px] font-medium text-primary underline underline-offset-2 hover:no-underline"
              >
                Tentar novamente
              </button>
            </div>
          ) : null}

          {items === null && loading ? (
            <p className="mt-3 text-xs text-muted-foreground">Carregando participantes…</p>
          ) : null}

          {items !== null && items.length === 0 && !erro ? (
            <p className="mt-3 text-xs text-muted-foreground">
              Nenhum participante importado nesta pesquisa ainda.
              {podeGerenciar ? " Você pode cadastrar manualmente acima." : ""}
            </p>
          ) : null}

          {items !== null && items.length > 0 ? (
            visiveis.length ? (
              <>
                <ul className={cn("mt-2 divide-y divide-border/60", loading && "opacity-60 transition-opacity")}>
                  {pageItems.map((item) => (
                    <ParticipanteRow
                      key={item.id}
                      item={item}
                      podeGerenciar={podeGerenciar}
                      busy={loading}
                      onOpen={(kind) => {
                        setForm(kind === "edit" ? { kind: "edit", item } : { kind: "view", item });
                        // `item` aqui é o retrato da última `carregar()` — a falha de
                        // WhatsApp pode ter chegado pelo webhook depois disso, e sem
                        // recarregar o aviso do canal abriria sempre um passo atrasado.
                        void carregar();
                      }}
                    />
                  ))}
                </ul>

                {paginado ? (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2 text-[11px] text-muted-foreground">
                    <div>
                      Mostrando {pageStartIndex + 1}-{Math.min(pageStartIndex + pageItems.length, visiveis.length)} de{" "}
                      {visiveis.length}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="flex items-center gap-1.5">
                        Linhas
                        <select
                          className="h-7 rounded-md border border-border bg-background px-1.5 text-[11px] text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                          value={pageSize}
                          onChange={(event) => setPageSize(Number(event.target.value))}
                          aria-label="Participantes por página"
                        >
                          {PAGE_SIZE_OPTIONS.map((size) => (
                            <option key={size} value={size}>
                              {size}
                            </option>
                          ))}
                        </select>
                      </label>
                      <span>
                        Página {safeCurrentPage} de {totalPages}
                      </span>
                      <div className="flex items-center gap-1">
                        <Button
                          variant="outline"
                          size="sm"
                          type="button"
                          className="h-7 px-2 text-[11px]"
                          disabled={safeCurrentPage <= 1}
                          onClick={() => setCurrentPage(Math.max(1, safeCurrentPage - 1))}
                        >
                          Anterior
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          type="button"
                          className="h-7 px-2 text-[11px]"
                          disabled={safeCurrentPage >= totalPages}
                          onClick={() => setCurrentPage(Math.min(totalPages, safeCurrentPage + 1))}
                        >
                          Próxima
                        </Button>
                      </div>
                    </div>
                  </div>
                ) : null}
              </>
            ) : (
              <p className="mt-3 text-xs text-muted-foreground">Nenhum participante bate com o filtro.</p>
            )
          ) : null}

          {items !== null && items.length > 0 && !podeGerenciar ? (
            <p className="mt-2 text-[11px] text-muted-foreground">
              Somente leitura: Usuário não tem permissão para acessar o recurso completo.
            </p>
          ) : null}
        </div>
      ) : null}

      {acao?.kind === "enviar" ? (
        <EnvioModal
          cardId={cardId}
          item={acao.item}
          origem={acao.origem}
          onClose={() => setAcao(null)}
          onEnviado={(mensagem) => {
            setAcao(null);
            mostrarAviso(mensagem);
            // Recarrega para a contagem de envios (e o rótulo do botão) virem da API.
            void carregar();
          }}
          // Recarrega sem fechar: o modal está mostrando por que não deu, e fechar
          // por cima esconderia o motivo. A lista chega certa por trás.
          onDesatualizado={() => void carregar()}
        />
      ) : null}

      {acao?.kind === "excluir" ? (
        <ExclusaoModal
          item={acao.item}
          onClose={() => setAcao(null)}
          onExcluido={(mensagem) => {
            setAcao(null);
            mostrarAviso(mensagem);
            void carregar();
          }}
        />
      ) : null}

      {form ? (
        <ParticipanteForm
          cardId={cardId}
          mode={form}
          onClose={() => setForm(null)}
          onExcluir={
            form.kind === "edit"
              ? () => {
                  // Fecha o formulário antes: dois Overlays empilhados dividiriam o
                  // Escape e o operador fecharia os dois de uma vez.
                  const item = form.item;
                  setForm(null);
                  setAcao({ kind: "excluir", item });
                }
              : undefined
          }
          onSaved={(mensagem, salvo, origem) => {
            setForm(null);
            mostrarAviso(mensagem);
            void carregar();
            // Direto na escolha de canal. A pergunta "deseja enviar agora?" que
            // existia aqui era uma tela só para responder sim — e quem responde não
            // tem o "Cancelar" do próprio modal, que não dispara nada. Uma tela a
            // menos entre salvar e mandar, com a confirmação preservada no fim.
            setAcao({ kind: "enviar", item: salvo, origem });
          }}
        />
      ) : null}
    </div>
  );
}
