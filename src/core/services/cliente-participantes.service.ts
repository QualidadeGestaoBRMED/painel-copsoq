import { nuncaHouveEnvio, recebeuConvite } from "@/src/core/services/participante-form.service";
import type { ClienteConvite, ClienteParticipante } from "@/src/types/cliente";
import type { ParticipanteListItem } from "@/src/types/participante";

// Participante como o cliente o vê: sem documento, e-mail, telefone ou trilha
// de envio — só quem é, onde está e em que pé está o convite e a resposta.

export function conviteDoParticipante(item: ParticipanteListItem): ClienteConvite {
  const recebeu = recebeuConvite(item);
  if (recebeu === true) return "recebido";
  if (recebeu === null) return null;
  return nuncaHouveEnvio(item) ? "nao_enviado" : "nao_entregue";
}

const texto = (value: string | null | undefined) => {
  const limpo = String(value ?? "").trim();
  return limpo || null;
};

export function toClienteParticipantes(items: ParticipanteListItem[]): ClienteParticipante[] {
  const collator = new Intl.Collator("pt-BR", { sensitivity: "base" });
  return items
    .filter((item) => item.active)
    .map((item) => ({
      id: item.id,
      nome: texto(item.name) ?? "Sem nome cadastrado",
      ghe: texto(item.ghe),
      setor: texto(item.sector),
      cargo: texto(item.role),
      respondeu: item.responded,
      convite: conviteDoParticipante(item),
    }))
    .sort((a, b) => collator.compare(a.nome, b.nome));
}
