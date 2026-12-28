// Atendente automático SEM IA: respostas prontas por palavra-chave, montadas com os dados do restaurante.
// Regras puras (sem banco nem rede) para dar para testar.

export type Intent = "atendente" | "pedido" | "horario" | "entrega" | "tempo" | "retirada" | "pagamento" | "cardapio";

export const strip = (s: string) => (s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const RULES: [Intent, RegExp][] = [
  ["atendente", /\b(atendente|humano|pessoa|falar com (alguem|voce|voces|o dono|gerente)|reclama\w*|cancel\w*|problema|errad\w*|veio faltando|nao chegou|reembolso)\b/],
  ["pedido", /\b(meu pedido|pedido #?\d+|cade (meu|o) pedido|status|ja saiu|saiu pra entrega|chegando|acompanhar|ta vindo|esta vindo)\b/],
  ["horario", /\b(horario|horarios|abre|abrem|aberto|aberta|abertos|fecha|fecham|fechado|funciona\w*|que horas|hoje tem|tao abertos|estao abertos)\b/],
  ["entrega", /\b(entrega\w*|taxa|frete|bairro|delivery|km|entregam|motoboy)\b/],
  ["tempo", /\b(quanto tempo|demora\w*|tempo de|minutos|previsao|leva quanto)\b/],
  ["retirada", /\b(retir\w*|buscar|endereco|onde fica|onde voces ficam|localiza\w*|local|ponto de referencia)\b/],
  ["pagamento", /\b(pix|cartao|credito|debito|dinheiro|pagamento|pagar|troco|forma de pag\w*)\b/],
  ["cardapio", /\b(cardapio|menu|preco|precos|valor|valores|quanto custa|quanto e|quanto fica|pedir|fazer (um )?pedido|encomendar|oi+|ola|opa|eae|e ai|bom dia|boa tarde|boa noite|boa|tem o que|o que tem)\b/],
];

export function detectIntents(text: string): Intent[] {
  const t = strip(text).replace(/[^\p{L}\p{N}#\s]/gu, " ");
  if (!t.trim()) return [];
  return RULES.filter(([, re]) => re.test(t)).map(([i]) => i);
}

const brl = (v: number) => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const DAY = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const DAY_FULL = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const hhmm = (s: string) => s.replace(/^(\d\d):00$/, "$1h").replace(/^(\d\d):(\d\d)$/, "$1h$2").replace(/^0/, "");
const PAY: Record<string, string> = { pix: "Pix", cartao: "cartão (na entrega)", dinheiro: "dinheiro", online: "Pix ou cartão online, direto no cardápio" };
const STATUS: Record<string, string> = {
  new: "recebido e aguardando o restaurante aceitar", preparing: "em preparo 👨‍🍳", ready: "pronto ✅",
  out_for_delivery: "a caminho 🛵", delivered: "entregue", cancelled: "cancelado",
};

type Slot = { open: string; close: string };
export type RestaurantInfo = {
  name: string; slug: string; address: string | null; accepts_delivery: boolean; accepts_pickup: boolean;
  min_order: number; free_delivery_above: number | null; avg_minutes: number | null; payment_methods: string[];
  hours: Record<string, Slot[]> | null; force_status: string | null;
  bot_texts?: { saudacao?: string; atendente?: string; fallback?: string; faq?: { keywords: string; answer: string }[] } | null;
};

const fill = (t: string, r: RestaurantInfo, link: string) => t.replace(/\{link\}/gi, link).replace(/\{nome\}/gi, r.name).trim();

/** Perguntas próprias do restaurante (ex.: "estacionamento, vaga" → resposta). */
export function faqAnswers(text: string, r: RestaurantInfo, link: string): string[] {
  const t = ` ${strip(text).replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ")} `;
  return (r.bot_texts?.faq ?? [])
    .filter((f) => f.answer?.trim() && f.keywords.split(",").map((k) => strip(k).trim()).filter(Boolean).some((k) => t.includes(` ${k} `) || (k.length > 4 && t.includes(k))))
    .map((f) => fill(f.answer, r, link));
}

/** "qua a dom, 19h às 23h59 · seg e ter: fechado" */
export function hoursText(hours: RestaurantInfo["hours"]): string {
  if (!hours || !Object.keys(hours).length) return "";
  const key = (i: number) => (hours[String(i)] ?? []).map((s) => `${hhmm(s.open)} às ${hhmm(s.close)}`).join(" e ");
  const order = [1, 2, 3, 4, 5, 6, 0];
  const groups: { days: number[]; k: string }[] = [];
  for (const d of order) {
    const k = key(d);
    const last = groups[groups.length - 1];
    if (last && last.k === k) last.days.push(d); else groups.push({ days: [d], k });
  }
  const label = (days: number[]) => days.length === 1 ? DAY[days[0]] : days.length === 2 ? `${DAY[days[0]]} e ${DAY[days[1]]}` : `${DAY[days[0]]} a ${DAY[days[days.length - 1]]}`;
  const open = groups.filter((g) => g.k).map((g) => `${label(g.days)}, ${g.k}`);
  const closed = groups.filter((g) => !g.k).map((g) => label(g.days));
  return open.join(" · ") + (closed.length ? ` · ${closed.join(", ")}: fechado` : "");
}

/** Próxima abertura (texto) a partir de agora, no fuso de Fortaleza. */
export function nextOpening(hours: RestaurantInfo["hours"], now = new Date()): string | null {
  if (!hours || !Object.keys(hours).length) return null;
  const local = new Date(now.getTime() - 3 * 3_600_000);
  const minsNow = local.getUTCHours() * 60 + local.getUTCMinutes();
  for (let add = 0; add < 8; add++) {
    const d = (local.getUTCDay() + add) % 7;
    for (const s of hours[String(d)] ?? []) {
      const [h, m] = s.open.split(":").map(Number);
      if (add === 0 && h * 60 + m <= minsNow) continue;
      const when = add === 0 ? "hoje" : add === 1 ? "amanhã" : DAY_FULL[d];
      return `${when} às ${hhmm(s.open)}`;
    }
  }
  return null;
}

export function buildReply(
  intents: Intent[],
  r: RestaurantInfo,
  ctx: { open: boolean; link: string; zones: { name: string; fee: number }[]; orders: { number: number; status: string; id: string }[]; trackBase: string },
  extra: string[] = [],
): { text: string; handoff: boolean } | null {
  if (!intents.length && !extra.length) return null;
  if (intents.includes("atendente")) {
    const t = r.bot_texts?.atendente?.trim();
    return { text: t ? fill(t, r, ctx.link) : "Certo! Já chamei alguém da equipe para te responder por aqui. Só um instante 🙏", handoff: true };
  }
  const parts: string[] = [...extra];
  const closedLine = () => {
    const next = nextOpening(r.hours);
    return `No momento estamos *fechados*${next ? `; abrimos ${next}` : ""}. Você já pode ver o cardápio pelo link 😉`;
  };
  if (intents.includes("pedido")) {
    const o = ctx.orders[0];
    parts.push(o
      ? `Seu pedido *#${o.number}* está ${STATUS[o.status] ?? o.status}.\nAcompanhe aqui: ${ctx.trackBase}${o.id}`
      : "Não encontrei pedido recente neste número. Se pediu por outro número, me diga o número do pedido que eu chamo a equipe 🙏");
  }
  if (intents.includes("horario")) {
    const h = hoursText(r.hours);
    parts.push(`${r.force_status === "closed" || !ctx.open ? closedLine() : "Estamos *abertos* agora ✅"}${h ? `\n🕒 Horários: ${h}` : ""}`);
  }
  if (intents.includes("entrega")) {
    if (!r.accepts_delivery) parts.push("No momento não fazemos entrega, só retirada no local.");
    else {
      const z = ctx.zones.map((z) => `▫️ ${z.name}: ${Number(z.fee) ? brl(z.fee) : "grátis"}`).join("\n");
      parts.push([
        "🛵 Fazemos entrega!", z ? `Taxas:\n${z}` : "",
        r.free_delivery_above ? `🎁 Frete grátis em pedidos a partir de ${brl(r.free_delivery_above)}.` : "",
        Number(r.min_order) ? `Pedido mínimo: ${brl(r.min_order)}.` : "",
      ].filter(Boolean).join("\n"));
    }
  }
  if (intents.includes("tempo") && !intents.includes("pedido")) {
    parts.push(r.avg_minutes ? `⏱️ O tempo médio é de cerca de ${r.avg_minutes} minutos, a partir da confirmação do pedido.` : "O tempo depende do movimento; assim que o pedido for aceito, a gente te avisa por aqui.");
  }
  if (intents.includes("retirada")) {
    parts.push(r.accepts_pickup
      ? `🏪 Pode retirar no local${r.address ? `:\n📍 ${r.address}` : "."}`
      : `${r.address ? `📍 ${r.address}\n` : ""}No momento trabalhamos só com entrega.`);
  }
  if (intents.includes("pagamento")) {
    parts.push(`💳 Aceitamos: ${(r.payment_methods ?? []).map((m) => PAY[m] ?? m).join(", ")}.`);
  }
  const wantsMenu = intents.includes("cardapio");
  if (wantsMenu || parts.length) {
    const greet = r.bot_texts?.saudacao?.trim();
    if (wantsMenu && parts.length === 0 && greet) {
      const g = fill(greet, r, ctx.link);
      const closed0 = !ctx.open && !intents.includes("horario") ? `\n\n${closedLine()}` : "";
      return { text: (g.includes(ctx.link) ? g : `${g}\n${ctx.link}`) + closed0, handoff: false };
    }
    if (extra.length && !wantsMenu && parts.length === extra.length && extra.some((e) => e.includes(ctx.link))) {
      return { text: parts.join("\n\n"), handoff: false };
    }
    const head = wantsMenu && parts.length === 0 ? `Olá! 👋 Aqui é o *${r.name}*.\n` : "";
    const closed = !ctx.open && !intents.includes("horario") ? `\n${closedLine()}` : "";
    parts.push(`${head}📲 Veja o cardápio e faça seu pedido por aqui:\n${ctx.link}${closed}`);
  }
  return { text: parts.join("\n\n"), handoff: false };
}

export function fallbackReply(r: RestaurantInfo, link: string): string {
  const t = r.bot_texts?.fallback?.trim();
  if (t) { const f = fill(t, r, link); return f.includes(link) ? f : `${f}\n${link}`; }
  return `Olá! 👋 Aqui é o *${r.name}*.\nPara pedir, é só abrir o cardápio:\n${link}\n\nPosso te ajudar com horário, entrega, retirada, pagamento ou o andamento do pedido. Se preferir falar com alguém, digite *atendente*.`;
}

/** Mensagem que encerra a conversa ("ok", "obrigado", "valeu", "kkk", figurinha, só emoji): não pede resposta. */
export function isCloser(text: string): boolean {
  const t = strip(text).replace(/\[(figurinha|imagem)\]/g, " ").replace(/[^\p{L}\p{N}?\s]/gu, " ").replace(/\s+/g, " ").trim();
  if (!t) return true;
  if (t.length > 40 || t.includes("?")) return false;
  return /^((ok|okay|blz|beleza|certo|valeu|vlw|obrigad[oa]|obg|brigad[oa]|show|top|perfeito|otimo|massa|combinado|entendi|ta bom|tudo bem|sim|nao|joia|k+|ha+|rs+|tchau|ate mais)\s?)+$/.test(t);
}

export const AUDIO_REPLY = "Ainda não consigo ouvir áudios por aqui 🙏 Pode me escrever sua dúvida? Se quiser pedir, o cardápio está no link:";
