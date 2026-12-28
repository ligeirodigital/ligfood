import type { Order, PaymentMethod } from "./types";

export const brl = (v: number) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const PAYMENT_LABEL: Record<PaymentMethod, string> = { pix: "Pix", cartao: "Cartão na entrega", dinheiro: "Dinheiro", online: "Pago online (Pix/cartão)" };

export const DAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

export function onlyDigits(v: string) {
  return v.replace(/\D/g, "");
}

export function maskPhone(v: string) {
  const d = onlyDigits(v).slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}`;
}

/** Número no formato do wa.me (com 55). */
export function waNumber(phone: string) {
  const d = onlyDigits(phone);
  return d.startsWith("55") && d.length >= 12 ? d : `55${d}`;
}

export function waLink(phone: string, text: string) {
  return `https://wa.me/${waNumber(phone)}?text=${encodeURIComponent(text)}`;
}

export function slugify(v: string) {
  return v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export function orderText(o: Order, restaurantName: string) {
  const lines = [`*Pedido #${o.number} — ${restaurantName}*`, ""];
  for (const it of o.items) {
    lines.push(`${it.quantity}x ${it.name} — ${brl(it.total)}`);
    for (const op of it.options) lines.push(`   • ${op.group}: ${op.option}`);
    if (it.notes) lines.push(`   Obs: ${it.notes}`);
  }
  lines.push("", `Subtotal: ${brl(o.subtotal)}`);
  if (o.fulfillment === "delivery") lines.push(`Entrega (${o.zone_name}): ${brl(o.delivery_fee)}`);
  lines.push(`*Total: ${brl(o.total)}*`, "");
  lines.push(`Pagamento: ${PAYMENT_LABEL[o.payment_method]}${o.payment_method === "online" ? (o.payment_status === "paid" ? " — PAGO" : " — aguardando pagamento") : ""}${o.change_for ? ` (troco para ${brl(o.change_for)})` : ""}`);
  lines.push(o.fulfillment === "delivery" ? `Entregar em: ${o.address} — ${o.zone_name}` : "Retirada no local");
  lines.push(`Cliente: ${o.customer_name} · ${maskPhone(o.customer_phone)}`);
  if (o.notes) lines.push(`Obs: ${o.notes}`);
  return lines.join("\n");
}

export function minutesSince(iso: string) {
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
}

/** "#FF6A00" -> "25 100% 50%" (formato das variáveis de cor do Tailwind). */
export function hexToHslTriple(hex: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
  if (!m) return "25 100% 50%";
  const n = parseInt(m[1], 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
  }
  return `${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
}

export function friendlyError(e: unknown) {
  const msg = (e as { message?: string })?.message || String(e);
  if (/Failed to fetch|NetworkError/i.test(msg)) return "Sem conexão. Tente de novo.";
  return msg.replace(/^.*?ERROR:\s*/, "");
}
