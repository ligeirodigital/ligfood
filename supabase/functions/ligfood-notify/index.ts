// Avisos automáticos pelo WhatsApp do restaurante (Evolution): pedido novo para o restaurante e
// confirmação/andamento para o cliente. Chamado pelo gatilho ligfood.tg_orders_notify (pg_net).
// Publicado sem JWT; exige ?k=<ligfood.config.notify_key>.
// deno-lint-ignore-file no-explicit-any
import postgres from "npm:postgres@3.4.4";
import { cfg, sendText } from "../_shared/evo.ts";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { max: 1, prepare: false });
const SITE = "https://ligfood.vercel.app";
const brl = (v: number) => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const PAY: Record<string, string> = { pix: "Pix", cartao: "Cartão na entrega", dinheiro: "Dinheiro", online: "Online (Pix/cartão) — confira \"Pago\" no painel antes de enviar" };
const firstName = (n: string) => {
  const w = (n ?? "").trim().split(/\s+/)[0] ?? "";
  return /^[A-Za-zÀ-ÖØ-öø-ÿ]{2,20}$/.test(w) ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : "";
};
const withDdi = (p: string) => { const d = String(p ?? "").replace(/\D/g, ""); return d.startsWith("55") && d.length >= 12 ? d : `55${d}`; };

function itemLines(o: any) {
  return (o.items ?? []).flatMap((it: any) => [
    `${it.quantity}x ${it.name}`,
    ...(it.options ?? []).map((op: any) => `   • ${op.option}`),
    ...(it.notes ? [`   Obs: ${it.notes}`] : []),
  ]);
}

function restaurantMsg(o: any, r: any) {
  const lines = [`🔔 *Novo pedido #${o.number}* — ${brl(o.total)}`, "", ...itemLines(o), ""];
  lines.push(o.fulfillment === "delivery" ? `🛵 Entrega: ${o.address} (${o.zone_name})` : "🏪 Retirada no local");
  lines.push(`💳 ${PAY[o.payment_method] ?? o.payment_method}${o.change_for ? ` · troco p/ ${brl(o.change_for)}` : ""}`);
  lines.push(`👤 ${o.customer_name} · +${withDdi(o.customer_phone)}`);
  if (o.notes) lines.push(`📝 ${o.notes}`);
  lines.push("", `Aceite no painel: ${SITE}/painel`);
  return lines.join("\n");
}

function customerMsg(o: any, r: any, event: string): string | null {
  const nome = firstName(o.customer_name);
  const oi = `Olá${nome ? `, ${nome}` : ""}!`;
  const link = `${SITE}/${r.slug}/pedido/${o.id}`;
  if (event === "new") {
    return `${oi} Recebemos seu pedido *#${o.number}* no ${r.name} ✅\nTotal: *${brl(o.total)}*\n\nAcompanhe por aqui: ${link}`;
  }
  switch (o.status) {
    case "preparing": return `${oi} Seu pedido *#${o.number}* foi aceito e já está sendo preparado 👨‍🍳${r.avg_minutes ? `\nPrevisão: cerca de ${r.avg_minutes} min.` : ""}`;
    case "ready": return o.fulfillment === "pickup" ? `${oi} Seu pedido *#${o.number}* está pronto para retirada ✅${r.address ? `\n📍 ${r.address}` : ""}` : null;
    case "out_for_delivery": return `${oi} Seu pedido *#${o.number}* saiu para entrega 🛵`;
    case "delivered": return `Pedido *#${o.number}* entregue. Obrigado pela preferência! 🧡\n— ${r.name}`;
    case "cancelled": return `${oi} Seu pedido *#${o.number}* foi cancelado. Se tiver alguma dúvida, é só responder esta mensagem.`;
    default: return null;
  }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("ok");
  const key = await cfg(sql, "notify_key");
  if (!key || new URL(req.url).searchParams.get("k") !== key) return new Response("forbidden", { status: 403 });
  const { order_id, event } = await req.json().catch(() => ({}));
  if (!order_id) return new Response("bad", { status: 400 });

  const [o] = await sql`select * from ligfood.orders where id = ${order_id}`;
  if (!o) return new Response("no order");
  const [r] = await sql`select * from ligfood.restaurants where id = ${o.restaurant_id}`;
  if (!r?.wa_instance || r.wa_status !== "open") return new Response("whatsapp off");

  const sent: string[] = [];
  if (event === "new" && r.notify_new_order) {
    const target = r.notify_phone || (r.whatsapp && r.whatsapp !== r.wa_number ? r.whatsapp : null);
    if (target && target !== r.wa_number) {
      if (await sendText(sql, r, target, restaurantMsg(o, r), "sistema")) sent.push("restaurante");
    }
  }
  if (r.notify_customer) {
    const text = customerMsg(o, r, event);
    if (text && await sendText(sql, r, withDdi(o.customer_phone), text, "sistema")) sent.push("cliente");
  }
  return new Response(JSON.stringify({ ok: true, sent }), { headers: { "Content-Type": "application/json" } });
});
