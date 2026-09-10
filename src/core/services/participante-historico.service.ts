import { nomeDeUsuario } from "@/src/core/services/participante-audit.service";
import { causaDoFailureCode } from "@/src/core/services/participante-form.service";
import type { ParticipanteFailureCode, ParticipanteHistoricoEvento } from "@/src/types/participante";

// Apresentação do histórico de UMA pessoa (`/participante/{av}/{id}/history`).
// Fica em `core/` pelo mesmo motivo dos outros dois serviços de trilha: a
// formatação roda no client, que não pode importar de `data/` (server-only), e
// aqui dá para testar sem banco e sem API.
//
// Duas regras moldam este arquivo:
//
//  1. **`type`, `status` e `channel` são strings abertas.** O contrato avisa que
//     valor novo pode aparecer sem versionar a API. Então a classificação é por
//     token (o `type` CONTÉM "RESEND"), não por igualdade com uma lista fechada:
//     `NOTIFICATION_RESEND_INDIVIDUAL` e um futuro `NOTIFICATION_RESEND_X` caem
//     no mesmo lugar sem ninguém tocar aqui.
//  2. **Evento desconhecido aparece, com o valor cru no título.** Esconder a
//     linha faria o histórico mentir por omissão; mostrar o enum ao menos diz
//     que algo foi registrado ali. Mesma decisão do histórico do card.

export type HistoricoTipo =
  // Nascimento da CAMPANHA, não da pessoa. Vem no histórico de todo mundo dela e
  // é sempre o evento mais antigo — quando existe: campanha legada não tem.
  | "criacaoPesquisa"
  | "criacao"
  | "edicao"
  | "exclusao"
  | "envio"
  | "reenvio"
  | "lembrete"
  | "processamento"
  | "desconhecido";

// Um campo que mudou, já pronto para o "de → para" da tela. `de` nulo = a API
// só informou o valor novo (é o caso do payload achatado), e a tela mostra só
// esse lado em vez de inventar um valor anterior.
export type AlteracaoCampo = {
  campo: string;
  rotulo: string;
  de: string | null;
  para: string | null;
  // Só no campo de canais: os ids crus do estado resultante (`["email"]`), para
  // a tela desenhar as mesmas etiquetas do formulário em vez de uma frase. Lista
  // vazia é resposta ("nenhum canal"); `null` é "este campo não é de canais".
  canais: string[] | null;
  // Só no contato que foi APAGADO do cadastro, não trocado por outro valor.
  // Ausente = não foi apagado, ou não dá para saber. Ver
  // `marcarContatosRemovidos`.
  removido?: boolean;
};

// O resultado de UM canal dentro de um disparo. `situacao`/`causa`/`falhou`
// são por transporte — o e-mail pode ter chegado enquanto o WhatsApp falhou no
// mesmo disparo — então vivem aqui, não na linha inteira.
export type HistoricoCanalResultado = {
  // O canal cru e normalizado (`email`). Cru porque quem desenha é a etiqueta,
  // e ela é a MESMA do formulário de participante — escolhida por id, não por
  // texto: amarrar a etiqueta ao rótulo faria trocar "e-mail" por "E-mail"
  // apagar o envelope sem ninguém perceber.
  canalId: string;
  // "escolhido no disparo", quando o operador restringiu o envio a um canal.
  // Null = foi para todos os habilitados, que é o padrão.
  restricaoDeCanal: string | null;
  // Situação da mensagem/execução, em palavras ("enviado", "entregue",
  // "concluído"). Fica **null quando há `causa`**: "falha permanente" ao lado de
  // "o endereço não existe" é a mesma notícia duas vezes, e a segunda em jargão.
  // Numa falha sem causa, ganha o "sem motivo informado" — é o que diz ao
  // operador para não procurar um motivo que a API não tem.
  situacao: string | null;
  falhou: boolean;
  // Por que não chegou, em português e com a conduta junto — as mesmas frases do
  // formulário. Null quando o canal não falhou ou quando a API não classificou
  // a falha.
  causa: string | null;
};

export type HistoricoEventoParticipanteView = {
  // Chave estável para a lista.
  id: string;
  tipo: HistoricoTipo;
  titulo: string;
  // Quem pediu, já em nome legível — e "automático" quando não houve pessoa
  // atrás. A linha mostra só isto, sem prefixo: `actor_id` é declarado por quem
  // chama a API e não é identidade provada, então a tela não faz dele afirmação
  // de autoria; é atribuição de log, como em qualquer linha do tempo.
  autor: string;
  // Um item por canal que saiu neste disparo — vazio quando o evento não é
  // notificação. A API entrega um evento POR CANAL para o mesmo disparo (o
  // contrato tipa `channel` como escalar, não array): um reenvio em lote por
  // WhatsApp e e-mail chega como dois eventos cru com o mesmo instante e o
  // mesmo `type`. `descreverHistoricoParticipante` funde esses eventos numa
  // linha só antes de chegar aqui — sem isso a tela mostrava duas atividades
  // idênticas ("Pesquisa reenviada em lote", "2 elegíveis" duas vezes),
  // diferindo só no canal escondido atrás do "mostrar", e lia como duplicata
  // o que é o mesmo disparo contado por dois transportes.
  canais: HistoricoCanalResultado[];
  quando: string;
  quandoISO: string;
  // Verdadeiro quando ALGUM canal do disparo falhou — o marcador e o título
  // pintam a linha inteira, não só o canal que falhou.
  falhou: boolean;
  // O que foi preenchido (criação) ou alterado (edição), na ordem do formulário.
  // Fica atrás do "mostrar" da linha: é detalhe de quem parou naquele evento, e
  // aberto de saída ele afogaria a linha do tempo — uma criação sozinha traz
  // sete campos.
  alteracoes: AlteracaoCampo[];
  // O que o `payload` diz além dos campos de cadastro: fluxo e tipo de link num
  // disparo, respostas, quórum e avisos num reprocessamento.
  detalhes: DetalhePayload[];
};

// ---------------------------------------------------------------------------
// Classificação
// ---------------------------------------------------------------------------

// Ordem IMPORTA: um lembrete automático é tipado como notificação
// (`NOTIFICATION_REMINDER`), e reenvio contém "SEND" em várias grafias. Do mais
// específico para o mais genérico, como um roteador.
const TIPO_POR_TOKEN: Array<[RegExp, HistoricoTipo]> = [
  [/REMINDER|LEMBRETE|NO_?RESPONSE|NAO_?RESPOSTA/, "lembrete"],
  [/RESEND|REENVIO/, "reenvio"],
  [/NOTIFICATION|SEND|ENVIO|INVITE|CONVITE/, "envio"],
  [/DEACTIVAT|DESATIV|DELETE|REMOV|EXCLU/, "exclusao"],
  // Antes do CREATE genérico: `EVALUATION_CREATE` é a campanha nascendo, e cair
  // em "Participante adicionado" diria que alguém foi cadastrado quando não foi.
  [/^(EVALUATION|AVALIACAO|ASSESSMENT)_?(CREATE|CRIA)/, "criacaoPesquisa"],
  [/CREATE|CRIA|IMPORT/, "criacao"],
  [/UPDATE|PATCH|EDIT|ALTERA/, "edicao"],
];

export function classificarEvento(evento: ParticipanteHistoricoEvento): HistoricoTipo {
  // `processing` é reprocessamento da avaliação e não tem `type` de cadastro nem
  // de disparo — decidir pelo kind evita que um "PROCESS_..." caia em envio por
  // conter uma sílaba parecida.
  if (evento.kind === "processing") return "processamento";
  const type = String(evento.type ?? "").toUpperCase();
  for (const [padrao, tipo] of TIPO_POR_TOKEN) {
    if (padrao.test(type)) return tipo;
  }
  return "desconhecido";
}

function tituloDoEvento(evento: ParticipanteHistoricoEvento, tipo: HistoricoTipo): string {
  const type = String(evento.type ?? "").toUpperCase();
  switch (tipo) {
    case "criacaoPesquisa":
      return "Pesquisa criada";
    case "criacao":
      return "Participante adicionado";
    case "edicao":
      return "Cadastro editado";
    case "exclusao":
      return "Participante excluído";
    case "envio":
      return "Pesquisa enviada";
    case "reenvio":
      // Lote e individual pedem ações diferentes de quem lê ("saiu para todo
      // mundo" contra "alguém mandou de novo só para esta pessoa"), e a API
      // distingue os dois no próprio type.
      return /BULK|LOTE/.test(type) ? "Pesquisa reenviada em lote" : "Pesquisa reenviada";
    case "lembrete":
      return "Lembrete de não resposta";
    case "processamento":
      return "Avaliação reprocessada";
    default:
      // O enum cru: é o que existe para mostrar, e some deixaria a linha do
      // tempo com um buraco silencioso.
      return String(evento.type ?? "").trim() || "Evento sem tipo";
  }
}

// ---------------------------------------------------------------------------
// Autor
// ---------------------------------------------------------------------------

// `sistema` é disparo de worker/cron: não houve pessoa, e "pedido por sistema"
// soaria como um usuário chamado sistema.
export function autorDoEvento(actorId: string | null | undefined): { autor: string; automatico: boolean } {
  const raw = String(actorId ?? "").trim();
  if (!raw || /^(sistema|system)$/i.test(raw)) return { autor: "automático", automatico: true };
  if (raw.toLowerCase().startsWith("email:")) {
    return { autor: nomeDeUsuario(raw.slice("email:".length)), automatico: false };
  }
  if (raw.toLowerCase().startsWith("api_key:")) {
    // Chave de API é integração, não pessoa — mas também não é automático: houve
    // uma requisição. Nomear a chave é o máximo que a API sabe, e é o caso dos
    // eventos anteriores ao `X-Operator-Email` (sem backfill possível).
    const id = raw.slice("api_key:".length).trim();
    return { autor: id ? `chave de API ${id}` : "chave de API", automatico: false };
  }
  return { autor: raw, automatico: false };
}

// ---------------------------------------------------------------------------
// Canal e situação
// ---------------------------------------------------------------------------

// QR Code não é canal de notificação na API (o enum dela é `email`/`whatsapp`),
// então normalmente não aparece — está aqui porque quem responde pelo código
// impresso é um caso real da pesquisa, e o dia em que a API registrar isso o
// rótulo já sai em português em vez de `qr_code`.
const ROTULO_CANAL_HISTORICO: Record<string, string> = {
  email: "e-mail",
  whatsapp: "WhatsApp",
  qrcode: "QR Code",
  qr_code: "QR Code",
  qr: "QR Code",
};

export function rotuloCanalHistorico(canal: string | null | undefined): string | null {
  const raw = String(canal ?? "").trim();
  if (!raw) return null;
  return ROTULO_CANAL_HISTORICO[raw.toLowerCase()] ?? raw;
}

// Rótulos CURTOS, próprios desta tela. Os de `participante-form.service` são
// escritos para completar "não chegou: …" ("não houve tentativa", "falha
// permanente, sem motivo informado") e ficariam compridos como etiqueta de uma
// linha do tempo, onde o que se lê é o estado, não a explicação.
const ROTULO_SITUACAO: Record<string, string> = {
  NOT_SENT: "não enviado",
  PENDING: "aguardando confirmação",
  SENT: "enviado",
  DELIVERED: "entregue",
  TEMPORARY_FAILURE: "falha temporária",
  PERMANENT_FAILURE: "falha permanente",
  REJECTED: "recusado",
  STARTED: "em execução",
  SUCCESS: "concluído",
  ERROR: "erro",
  BLOCKED: "bloqueado",
};

// Vermelho na tela. `NOT_SENT` fica fora de propósito: é ausência de tentativa
// (canal sem contato, canal não pedido no disparo), não recusa — pintá-lo de
// falha acusaria problema onde não houve nem mensagem.
const SITUACAO_FALHA = new Set(["TEMPORARY_FAILURE", "PERMANENT_FAILURE", "REJECTED", "ERROR", "BLOCKED"]);

// ---------------------------------------------------------------------------
// Por que não chegou
//
// `failure_code`/`failure_message` são os MESMOS de `last_notification`, então a
// tradução é a MESMA do formulário (`causaDoFailureCode`): mapa de código →
// texto só existe um no painel, e a mesma falha não é descrita de dois jeitos em
// duas telas.
//
//   1. `failure_message` — já vem em português, escrita para o operador na borda
//      da API a partir do próprio código. Ganha do rótulo local.
//   2. `failure_code` → `ROTULO_FAILURE_CODE`.
//   3. Nenhum dos dois → o status, dizendo que o motivo não veio.
//
// O passo 3 é caso real, não defeito: o contrato avisa que `failure_code` pode
// ser nulo em evento que falhou, quando o provedor não deixou motivo legível. É
// "sem motivo conhecido", e nunca sucesso.
//
// O diagnóstico cru do provedor (`detail`) SAIU do contrato — ele carregava o
// endereço do destinatário dentro. Fica em `notifications.detail`, no banco,
// para o suporte. Nada aqui pode voltar a depender dele.
// ---------------------------------------------------------------------------

type FalhaDoEvento = Pick<ParticipanteHistoricoEvento, "failure_code" | "failure_message">;

// A frase pronta: causa e conduta, começando com maiúscula porque aqui ela é
// linha inteira ("Motivo: …") e não o fim de "não chegou: …", que é como o
// formulário usa as mesmas palavras. `null` = a API não classificou, e quem
// chama cai no status.
export function causaDaFalha(evento: FalhaDoEvento): string | null {
  const traduzida = causaDoFailureCode(evento.failure_code);
  // Sem pontuação no fim: o texto da API às vezes vem com ponto, às vezes não, e
  // quem fecha a frase é o template — senão sai "não existe.. Corrija". Mesma
  // razão e mesmo `replace` do formulário.
  const bruta = (String(evento.failure_message ?? "").trim() || traduzida?.causa || "").replace(/[.;:\s]+$/, "");
  if (!bruta) return null;
  const causa = bruta.charAt(0).toUpperCase() + bruta.slice(1);
  // A conduta sai SEMPRE do código, nunca do texto: `failure_message` explica o
  // que houve, e o que fazer a respeito é decisão nossa por código — é o que faz
  // "endereço inexistente" pedir correção e "caixa indisponível" pedir espera.
  return traduzida?.acao ? `${causa}. ${traduzida.acao}` : `${causa}.`;
}

export function situacaoDoEvento(status: string | null | undefined): string | null {
  const raw = String(status ?? "").trim();
  if (!raw) return null;
  return ROTULO_SITUACAO[raw.toUpperCase()] ?? raw;
}

// ---------------------------------------------------------------------------
// O que foi preenchido / alterado
//
// A forma que a API manda hoje, em criação e edição:
//
//     "payload": {
//       "fields": ["canais_habilitados", "documento", "email", "funcao", …],
//       "values": { "ghe": "1", "setor": "Qualidade", "canais_habilitados": ["email"] }
//     }
//
// `fields` diz o que foi tocado; `values` traz o valor de PARTE deles. Os quatro
// campos pessoais ficam SEMPRE de fora, por regra da API (`CAMPOS_DE_CONTATO` lá:
// `nome`, `email`, `telefone_e164`, `documento`) — não é lacuna que um dia se
// preenche, é dado que a trilha não guarda. Daí a tela separar os dois grupos:
// mostrar esses campos com valor em branco leria como campo apagado, que é o
// oposto do que aconteceu.
//
// O resto do arquivo continua tolerante porque o contrato diz que o `payload` é
// "saco de chaves opcional: campo novo pode aparecer sem aviso e nenhum é
// garantido". Forma que não casa com nenhuma das conhecidas não vira linha — a
// tela mostra "Cadastro editado" e nada mais, em vez de inventar.
// ---------------------------------------------------------------------------

const ROTULO_CAMPO: Record<string, string> = {
  name: "Nome",
  nome: "Nome",
  email: "E-mail",
  phone: "Celular",
  telefone: "Celular",
  // Como a API nomeia o campo na trilha — é um dos quatro que ela omite o valor.
  telefone_e164: "Celular",
  celular: "Celular",
  document: "CPF/Passaporte",
  documento: "CPF/Passaporte",
  ghe: "GHE",
  sector: "Setor",
  setor: "Setor",
  role: "Função",
  funcao: "Função",
  channels: "Canais",
  canais: "Canais",
  canais_habilitados: "Canais",
  active: "Situação",
  identifier_type: "Tipo de identificação",
};

export function rotuloCampo(campo: string): string {
  return ROTULO_CAMPO[campo.toLowerCase()] ?? campo;
}

const CAMPOS_DE_CANAIS = new Set(["channels", "canais", "canais_habilitados"]);

// A API manda os campos em ordem alfabética da chave crua — "canais_habilitados"
// primeiro, "setor" por último. É ordem de banco. Na tela vale a ordem do
// formulário, que é como quem lê tem os campos na cabeça. Campo que não
// conhecemos vai para o fim, na ordem em que veio.
const ORDEM_DE_LEITURA = [
  "Nome",
  "E-mail",
  "Celular",
  "CPF/Passaporte",
  "GHE",
  "Setor",
  "Função",
  "Canais",
  "Situação",
  "Tipo de identificação",
];

function ordenarParaLeitura(alteracoes: AlteracaoCampo[]): AlteracaoCampo[] {
  const posicao = (alteracao: AlteracaoCampo) => {
    const indice = ORDEM_DE_LEITURA.indexOf(alteracao.rotulo);
    return indice === -1 ? ORDEM_DE_LEITURA.length : indice;
  };
  // `sort` é estável: campos desconhecidos empatam e preservam a ordem da API.
  return [...alteracoes].sort((a, b) => posicao(a) - posicao(b));
}

// Qual canal cada contato liga. Mesma regra do formulário (`canaisDeContato`):
// e-mail habilita o canal e-mail, celular habilita o WhatsApp. O documento fica
// de fora — o QR Code não é canal para a API, e documento não pode ser apagado.
const CANAL_DO_CONTATO: Record<string, string> = {
  email: "email",
  e_mail: "email",
  phone: "whatsapp",
  telefone: "whatsapp",
  telefone_e164: "whatsapp",
  celular: "whatsapp",
};

// Separa o contato APAGADO do contato trocado.
//
// A API não diz a diferença: `email` e `telefone_e164` vêm em `fields` sem valor
// (ela não repete contato), e "alterado" é tudo o que sobra. Mas ela diz o
// RESULTADO dos canais — e no painel o canal SEGUE o contato, porque
// `canaisDeContato` os deriva e o operador não edita canal à mão. Então:
//
//   contato tocado + canal dele fora da lista que sobrou = contato apagado.
//
// Vale só quando os canais vieram no mesmo payload, e é isso que torna a
// dedução segura: trocar o número por outro não mexe nos canais, então
// `canais_habilitados` nem aparece no evento e a linha continua dizendo
// "alterado". Desligar um canal sem tocar no contato também não casa — falta a
// outra metade. O falso positivo pediria trocar o contato e desligar o canal
// dele na mesma ordem, o que o painel não consegue fazer (o canal não é campo).
function marcarContatosRemovidos(alteracoes: AlteracaoCampo[]): AlteracaoCampo[] {
  const canais = alteracoes.find((alteracao) => alteracao.canais !== null)?.canais;
  if (!canais) return alteracoes;
  return alteracoes.map((alteracao) => {
    const canal = CANAL_DO_CONTATO[alteracao.campo.toLowerCase()];
    // Contato com valor não foi apagado — foi informado. Só o que veio mudo
    // entra na conta.
    if (!canal || alteracao.de !== null || alteracao.para !== null || canais.includes(canal)) return alteracao;
    return { ...alteracao, removido: true };
  });
}

function prepararAlteracoes(alteracoes: AlteracaoCampo[]): AlteracaoCampo[] {
  return marcarContatosRemovidos(ordenarParaLeitura(alteracoes));
}

// Onde a lista de campos pode estar. Ordem = precedência: um payload com
// `changes` e um `fields` solto usa o primeiro, que é o que tem os dois lados.
// `values` fica por último, para o caso de vir sem a lista de campos ao lado.
const CHAVES_DIFF = [
  "changes",
  "campos_alterados",
  "alteracoes",
  "changed_fields",
  "diff",
  "fields",
  "campos",
  "values",
  "valores",
];

// O mapa de valores que acompanha `fields`.
const CHAVES_VALORES = ["values", "valores"];
const CHAVES_ANTES = ["before", "antes", "old", "old_values", "anterior"];
const CHAVES_DEPOIS = ["after", "depois", "new", "new_values", "novo", "atual"];
const CHAVES_DE = ["from", "de", "old", "anterior", "antes", "old_value", "previous"];
const CHAVES_PARA = ["to", "para", "new", "novo", "depois", "atual", "new_value", "value"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// Procura o CONTAINER do diff. `null` é pulado de propósito: um payload com
// `changes: null` e um `fields` preenchido deve cair no segundo, não parar no
// primeiro que existe como chave.
function primeiroContainer(objeto: Record<string, unknown>, chaves: string[]): unknown {
  for (const chave of chaves) {
    if (objeto[chave] !== undefined && objeto[chave] !== null) return objeto[chave];
  }
  return undefined;
}

// Procura o VALOR de um lado do diff, e aqui `null` conta: é o campo apagado —
// justamente o que o histórico de um telefone removido precisa mostrar. Pular
// null faria "apagou o celular" virar "só sabemos o valor antigo".
function primeiroValor(objeto: Record<string, unknown>, chaves: string[]): unknown {
  for (const chave of chaves) {
    if (objeto[chave] !== undefined) return objeto[chave];
  }
  return undefined;
}

// `null`/ausente é "vazio", e dizer isso é informação: o histórico de um
// telefone apagado precisa mostrar que o campo ficou sem valor.
function formatarValor(valor: unknown): string | null {
  if (valor === undefined) return null;
  if (valor === null) return "(vazio)";
  if (typeof valor === "boolean") return valor ? "sim" : "não";
  if (Array.isArray(valor)) return valor.length ? valor.map((item) => String(item)).join(", ") : "(nenhum)";
  if (isRecord(valor)) return null;
  const texto = String(valor).trim();
  return texto || "(vazio)";
}

// Os canais do estado resultante, crus e normalizados. `null` = o campo não é de
// canais, ou a API não disse quais são — diferente de `[]`, que é "nenhum".
function canaisDoValor(campo: string, valor: unknown): string[] | null {
  if (!CAMPOS_DE_CANAIS.has(campo.toLowerCase())) return null;
  const bruto = Array.isArray(valor)
    ? valor
    : typeof valor === "string" && valor.trim()
      ? valor.split(",")
      : null;
  return bruto ? bruto.map((canal) => String(canal).trim().toLowerCase()).filter(Boolean) : null;
}

// Canal traduzido também no valor: o payload traz `["email"]`, e a linha diz
// "e-mail" em todo o resto da tela.
function formatarValorDoCampo(campo: string, valor: unknown): string | null {
  if (CAMPOS_DE_CANAIS.has(campo.toLowerCase()) && Array.isArray(valor)) {
    return valor.length
      ? valor.map((canal) => rotuloCanalHistorico(String(canal)) ?? String(canal)).join(", ")
      : "(nenhum)";
  }
  return formatarValor(valor);
}

function entradaDeCampo(campo: string, valor: unknown): AlteracaoCampo | null {
  const base = { campo, rotulo: rotuloCampo(campo) };
  // Forma completa: `{ from, to }` em qualquer das grafias.
  if (isRecord(valor)) {
    const novo = primeiroValor(valor, CHAVES_PARA);
    const de = formatarValorDoCampo(campo, primeiroValor(valor, CHAVES_DE));
    const para = formatarValorDoCampo(campo, novo);
    if (de === null && para === null) return null;
    return { ...base, de, para, canais: canaisDoValor(campo, novo) };
  }
  // Valor solto: só o lado novo. É o payload de ordem, que carrega o que foi
  // pedido, não o que estava antes.
  const para = formatarValorDoCampo(campo, valor);
  return para === null ? null : { ...base, de: null, para, canais: canaisDoValor(campo, valor) };
}

// Extrai o diff de um payload de edição. Vazio = a API não mandou (ou mandou
// numa forma que não dá para ler com segurança).
export function alteracoesDoPayload(payload: Record<string, unknown> | null | undefined): AlteracaoCampo[] {
  if (!isRecord(payload)) return [];

  // 1. Dois retratos, antes e depois: compara chave a chave e só o que mudou
  //    vira linha — mandar o cadastro inteiro é comum, e listar 8 campos
  //    "alterados" para uma troca de telefone é pior que não mostrar nada.
  const antes = primeiroContainer(payload, CHAVES_ANTES);
  const depois = primeiroContainer(payload, CHAVES_DEPOIS);
  if (isRecord(antes) && isRecord(depois)) {
    return prepararAlteracoes(
      [...new Set([...Object.keys(antes), ...Object.keys(depois)])]
        .map((campo) => {
          const de = formatarValorDoCampo(campo, antes[campo]);
          const para = formatarValorDoCampo(campo, depois[campo]);
          if (de === para) return null;
          return { campo, rotulo: rotuloCampo(campo), de, para, canais: canaisDoValor(campo, depois[campo]) };
        })
        .filter((entrada): entrada is AlteracaoCampo => entrada !== null),
    );
  }

  // 2. `fields` + `values`, que é a forma real de hoje. A lista de campos manda
  //    (ela é a que diz o que foi tocado) e o mapa preenche o que puder: campo
  //    sem valor vira entrada sem valor, e a tela o mostra num grupo à parte em
  //    vez de exibi-lo em branco, como se tivesse sido apagado.
  const container = primeiroContainer(payload, CHAVES_DIFF);
  const valores = primeiroContainer(payload, CHAVES_VALORES);
  if (Array.isArray(container)) {
    return prepararAlteracoes(
      container
        .map((item) => {
          if (typeof item === "string") {
            const campo = item.trim();
            if (!campo) return null;
            const valor = isRecord(valores) ? valores[campo] : undefined;
            return {
              campo,
              rotulo: rotuloCampo(campo),
              de: null,
              para: formatarValorDoCampo(campo, valor),
              canais: canaisDoValor(campo, valor),
            };
          }
          if (!isRecord(item)) return null;
          const campo = String(item.field ?? item.campo ?? item.name ?? "").trim();
          return campo ? entradaDeCampo(campo, item) : null;
        })
        .filter((entrada): entrada is AlteracaoCampo => entrada !== null),
    );
  }
  if (isRecord(container)) {
    return prepararAlteracoes(
      Object.entries(container)
        .map(([campo, valor]) => entradaDeCampo(campo, valor))
        .filter((entrada): entrada is AlteracaoCampo => entrada !== null),
    );
  }

  // 3. Payload achatado: as próprias chaves são os campos. Aqui só os campos
  //    CONHECIDOS entram — sem essa trava, `avaliacao_id`, `actor` e o que mais
  //    a API resolver anexar viriam para a tela como "campo alterado".
  return prepararAlteracoes(
    Object.entries(payload)
      .filter(([campo]) => campo.toLowerCase() in ROTULO_CAMPO)
      .map(([campo, valor]) => entradaDeCampo(campo, valor))
      .filter((entrada): entrada is AlteracaoCampo => entrada !== null),
  );
}

// ---------------------------------------------------------------------------
// O resto do payload: o que não é campo de cadastro
//
// Cada `kind`/`type` traz as suas chaves — disparo diz o fluxo e o tipo de link,
// reprocessamento diz respostas, quórum e avisos. Nenhuma é garantida, então
// cada uma é lida por tipo e só entra quando veio com o tipo certo: chave que
// falta simplesmente não vira linha.
// ---------------------------------------------------------------------------

export type DetalhePayload = { rotulo: string; valor: string };

function numero(valor: unknown): number | null {
  return typeof valor === "number" && Number.isFinite(valor) ? valor : null;
}

// A restrição de canal do reenvio individual (o `?channel=` do disparo), quando
// houve. **Chave ausente = foi para todos os canais habilitados** — a API nunca
// manda null, o lote nunca traz a chave, e ordem anterior à mudança também não.
//
// Não é o mesmo que o `channel` do evento: aquele diz por onde ESTA mensagem
// saiu, e este diz que o operador escolheu. A diferença é a resposta para "por
// que não foi por WhatsApp?" — escolha dele, ou a pessoa não tem o contato.
export function restricaoDeCanal(evento: ParticipanteHistoricoEvento): string | null {
  const payload = evento.payload;
  if (!isRecord(payload)) return null;
  const canal = String(payload.canal ?? "").trim().toLowerCase();
  if (!canal) return null;
  const doEvento = String(evento.channel ?? "").trim().toLowerCase();
  // No caso normal os dois são o mesmo canal: a linha já mostra qual é, e o que
  // falta dizer é que ele foi escolhido — não consequência de a pessoa ter só
  // esse contato. Divergiram, a frase nomeia o canal, para nada ser atribuído à
  // etiqueta errada.
  return canal === doEvento
    ? "escolhido no disparo"
    : `disparo restrito a ${rotuloCanalHistorico(canal) ?? canal}`;
}

export function detalhesDoPayload(
  evento: ParticipanteHistoricoEvento,
  tipo: HistoricoTipo,
): DetalhePayload[] {
  const payload = evento.payload;
  if (!isRecord(payload)) return [];
  const detalhes: DetalhePayload[] = [];

  // "reenvio" não entra: o título da linha já diz que foi reenvio, e repetir
  // enche o detalhe sem informar. AEP e AET, sim — são pesquisas diferentes.
  const fluxo = String(payload.fluxo ?? "").trim();
  if (fluxo && fluxo.toLowerCase() !== "reenvio") {
    detalhes.push({ rotulo: "Fluxo", valor: fluxo.toUpperCase() });
  }

  // Link genérico é o que explica um respondente que a pesquisa não consegue
  // amarrar a esta pessoa — vale a linha.
  if (typeof payload.link_generico === "boolean") {
    detalhes.push({ rotulo: "Link", valor: payload.link_generico ? "genérico" : "individual" });
  }

  // `elegiveis` conta o LOTE, não esta pessoa — no individual vale sempre 1 e
  // não informa nada. Só o lote mostra, e o rótulo diz de quem é o número, para
  // ninguém ler "12" como doze mensagens para quem está na tela.
  const elegiveis = numero(payload.elegiveis);
  if (elegiveis !== null && /BULK|LOTE/.test(String(evento.type ?? "").toUpperCase())) {
    detalhes.push({ rotulo: "Elegíveis no lote", valor: String(elegiveis) });
  }

  if (tipo === "processamento") {
    const respostas = numero(payload.total_respostas);
    if (respostas !== null) detalhes.push({ rotulo: "Respostas", valor: String(respostas) });
    if (typeof payload.quorum_atingido === "boolean") {
      detalhes.push({ rotulo: "Quórum", valor: payload.quorum_atingido ? "atingido" : "não atingido" });
    }
    const arquivos = numero(payload.arquivos_anexados);
    if (arquivos !== null) detalhes.push({ rotulo: "Arquivos anexados", valor: String(arquivos) });

    const avisos = Array.isArray(payload.avisos)
      ? payload.avisos.map((aviso) => String(aviso).trim()).filter(Boolean)
      : [];
    if (avisos.length) {
      detalhes.push({ rotulo: avisos.length === 1 ? "Aviso" : "Avisos", valor: avisos.join(" · ") });
    }

    const erro = String(payload.erro ?? "").trim();
    if (erro) detalhes.push({ rotulo: "Erro", valor: erro });
  }

  return detalhes;
}

// ---------------------------------------------------------------------------
// Montagem da linha
// ---------------------------------------------------------------------------

// "27 de agosto de 2026 09:37". Por extenso porque a linha do tempo é lida de
// cima para baixo e `27/08` no meio de vinte outras datas numéricas exige que o
// olho decodifique cada uma; e sem segundos, que não distinguem nada aqui — dois
// eventos do mesmo disparo caem no mesmo segundo de qualquer jeito.
//
// Em duas chamadas de propósito: um `toLocaleString` único com estas opções
// insere "às" no meio ("27 de agosto de 2026 às 09:37"), que é a forma correta
// em prosa e comprida demais para uma etiqueta.
function formatarData(iso: string): string | null {
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return null;
  const dia = data.toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" });
  const hora = data.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  return `${dia} ${hora}`;
}

// O resultado de um canal, a partir do evento cru que o descreve. `null`
// quando o evento não é `kind: "notification"` — os demais kinds (cadastro,
// avaliação, reprocessamento) nunca têm canal nem status, por contrato
// (`channel`, `status` e os campos de falha só existem em `notification`).
function canalResultadoDoEvento(evento: ParticipanteHistoricoEvento): HistoricoCanalResultado | null {
  if (evento.kind !== "notification") return null;
  const canalId = String(evento.channel ?? "").trim().toLowerCase();
  const status = String(evento.status ?? "").trim().toUpperCase();

  const falhou = SITUACAO_FALHA.has(status);
  // Só o que falhou tem causa: `failure_*` vem nulo no resto, e ler o campo em
  // evento de sucesso é o caminho para chamar de falha o que não é.
  const causa = falhou ? causaDaFalha(evento) : null;
  const situacaoBase = situacaoDoEvento(evento.status);

  return {
    canalId,
    restricaoDeCanal: restricaoDeCanal(evento),
    // Falha sem causa classificada é caso previsto no contrato (o provedor não
    // deixou motivo legível), e o texto diz isso — em vez de deixar o operador
    // procurando um "por quê" que não existe do outro lado.
    situacao: causa ? null : falhou && situacaoBase ? `${situacaoBase}, sem motivo informado` : situacaoBase,
    falhou,
    causa,
  };
}

// Descreve UM disparo — um ou mais eventos cru que compartilham instante e
// `type` (ver `agruparPorDisparo`). Campos que não variam por canal (título,
// autor, alterações, detalhes) saem do primeiro evento do grupo; os que variam
// (situação, causa, canal) viram um item de `canais` por evento do grupo.
function descreverGrupoDeEventos(
  grupo: ParticipanteHistoricoEvento[],
  indice: number,
): HistoricoEventoParticipanteView | null {
  const [primeiro] = grupo;
  // Sem data não há linha do tempo: o evento não tem onde ser colocado, e uma
  // linha com "Invalid Date" é pior que uma linha a menos.
  const quando = formatarData(primeiro.at);
  if (!quando) return null;

  const tipo = classificarEvento(primeiro);
  const { autor } = autorDoEvento(primeiro.actor_id);
  const canais = grupo
    .map((evento) => canalResultadoDoEvento(evento))
    .filter((canal): canal is HistoricoCanalResultado => canal !== null);

  return {
    id: `${primeiro.at}-${primeiro.kind}-${primeiro.type}-${indice}`,
    tipo,
    titulo: tituloDoEvento(primeiro, tipo),
    autor,
    canais,
    quando,
    quandoISO: primeiro.at,
    // Verdadeiro quando ALGUM canal do disparo falhou — um WhatsApp entregue e
    // um e-mail que falhou no mesmo disparo ainda precisam pintar a linha.
    falhou: canais.some((canal) => canal.falhou),
    // `email`, `telefone_e164` e `documento` nunca vêm em `values` (a API não
    // repete contato nem documento), e o que fazer com eles depende do evento:
    //
    //  · **Edição** — ficam. "E-mail: alterado" é a informação: de tudo o que
    //    havia para mexer, mexeram nele. Sem isso, editar só o e-mail abriria um
    //    detalhe vazio.
    //  · **Criação** — saem. Todo cadastro nasce com os campos preenchidos, e
    //    "E-mail: preenchido" diz o óbvio; o que informa ali são os valores.
    alteracoes: alteracoesDoPayload(primeiro.payload).filter(
      (alteracao) => tipo !== "criacao" || alteracao.de !== null || alteracao.para !== null,
    ),
    detalhes: detalhesDoPayload(primeiro, tipo),
    // `scope: assessment` não vira marca na linha. O evento da campanha inteira
    // continua aparecendo — é o que explica um disparo que esta pessoa não
    // pediu —, mas o próprio título já diz do que se trata ("Pesquisa criada",
    // "Avaliação reprocessada"), e uma etiqueta ao lado repetia isso.
  };
}

// Descreve um evento isolado — usado quando não há grupo para montar (testes,
// ou qualquer chamador que já tenha o evento avulso em mãos).
export function descreverEventoParticipante(
  evento: ParticipanteHistoricoEvento,
  indice = 0,
): HistoricoEventoParticipanteView | null {
  return descreverGrupoDeEventos([evento], indice);
}

// Chave de "mesmo disparo": mesmo `kind`, mesmo `type`, mesmo instante. É o
// que identifica duas linhas cruas como o MESMO reenvio contado por dois
// transportes, não duas ações distintas — a API entrega um evento de
// notificação POR CANAL (contrato: `channel` é escalar, não array), então um
// reenvio em lote com WhatsApp e e-mail habilitados chega como dois eventos
// com este trio idêntico, diferindo só em `channel`/`status`.
function chaveDoDisparo(evento: ParticipanteHistoricoEvento): string {
  return `${evento.kind} ${evento.type} ${evento.at}`;
}

// Agrupa os eventos cru que descrevem o MESMO disparo em listas próprias, na
// ordem em que o primeiro de cada grupo apareceu. Só `kind: "notification"`
// agrupa — é o único kind em que `channel` existe para diferenciar linhas que,
// de resto, descreveriam a mesma ação; os demais (cadastro, avaliação) seguem
// um evento por grupo, sem risco de colisão de chave entre eventos não
// relacionados.
function agruparPorDisparo(eventos: ParticipanteHistoricoEvento[]): ParticipanteHistoricoEvento[][] {
  const grupos = new Map<string, ParticipanteHistoricoEvento[]>();
  const ordem: string[] = [];
  eventos.forEach((evento, indiceOriginal) => {
    const chave = evento.kind === "notification" ? chaveDoDisparo(evento) : `_avulso_${indiceOriginal}`;
    if (!grupos.has(chave)) {
      grupos.set(chave, []);
      ordem.push(chave);
    }
    grupos.get(chave)!.push(evento);
  });
  return ordem.map((chave) => grupos.get(chave)!);
}

// A lista vem da API em ordem cronológica (mais antigo primeiro) e a tela lê do
// mais recente para o mais antigo — quem abre o histórico quer saber o que
// acabou de acontecer, não o primeiro envio de três meses atrás.
export function descreverHistoricoParticipante(
  eventos: ParticipanteHistoricoEvento[],
): HistoricoEventoParticipanteView[] {
  return agruparPorDisparo(
    eventos.filter(
      // Reprocessamento (`kind: "processing"`) é da AVALIAÇÃO inteira — quórum,
      // respostas, arquivos —, nada ali é sobre esta pessoa. Fora daqui, não do
      // classificador: `descreverGrupoDeEventos` continua descrevendo o evento
      // certinho ("Avaliação reprocessada"), para quando existir uma linha do
      // tempo da avaliação como um todo que precise dele.
      (evento) => evento.kind !== "processing",
    ),
  )
    .map((grupo, indice) => ({ view: descreverGrupoDeEventos(grupo, indice), indice }))
    .filter((item): item is { view: HistoricoEventoParticipanteView; indice: number } => item.view !== null)
    // Empate de instante desempata pelo índice AO CONTRÁRIO: como a API entrega
    // do mais antigo para o mais novo, quem veio antes na lista é o mais antigo e
    // desce. Sem isso, a criação da campanha e o primeiro disparo gravados no
    // mesmo segundo apareceriam na ordem errada — e "Pesquisa criada" é sempre o
    // pé da lista.
    .sort(
      (a, b) =>
        new Date(b.view.quandoISO).getTime() - new Date(a.view.quandoISO).getTime() || b.indice - a.indice,
    )
    .map((item) => item.view);
}
