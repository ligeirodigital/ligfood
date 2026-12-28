// Pagamento online pelo PagBank (Checkout hospedado: Pix, cartão de crédito e débito).
// - POST {action:"checkout", order_id}: cria (ou devolve) o link de pagamento de um pedido "online" pendente.
// - POST ?k=<pagbank_webhook_key>&r=<restaurant_id>: notificação do PagBank. Nunca confia no corpo:
//   consulta o pedido no PagBank com o token do restaurante antes de marcar como pago.
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { db: { schema: "ligfood" } });
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, apikey, authorization, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const SITE = "https://ligfood.vercel.app";
const FN = `${Deno.env.get("SUPABASE_URL")}/functions/v1/ligfood-pagbank`;
const base = (sandbox: boolean) => sandbox ? "https://sandbox.api.pagseguro.com" : "https://api.pagseguro.com";

async function cfg(key: string) {
  const { data } = await db.from("config").select("value").eq("key", key).maybeSingle();
  return data?.value as string | undefined;
}
async function settings(restaurantId: string) {
  const { data } = await db.from("payment_settings").select("token, sandbox, enabled").eq("restaurant_id", restaurantId).maybeSingle();
  return data?.token && data.enabled ? data : null;
}

async function checkout(orderId: string) {
  const { data: o } = await db.from("orders")
    .select("id, number, total, customer_name, customer_phone, payment_method, payment_status, payment_link, created_at, restaurant_id, restaurants(name, slug)")
    .eq("id", orderId).maybeSingle();
  if (!o || o.payment_method !== "online") return json({ error: "Pedido não encontrado" }, 404);
  if (o.payment_status === "paid") return json({ paid: true });
  if (o.payment_link) return json({ link: o.payment_link });
  if (Date.now() - new Date(o.created_at).getTime() > 2 * 3600_000) return json({ error: "Pedido antigo" }, 400);
  const s = await settings(o.restaurant_id);
  if (!s) return json({ error: "Pagamento online indisponível" }, 400);
  const key = await cfg("pagbank_webhook_key");
  const r = o.restaurants as unknown as { name: string; slug: string };
  const notify = `${FN}?k=${key}&r=${o.restaurant_id}`;
  const phone = String(o.customer_phone ?? "").replace(/\D/g, "").replace(/^55/, "");
  const body: Record<string, unknown> = {
    reference_id: o.id,
    expiration_date: new Date(Date.now() + 60 * 60_000).toISOString(),
    customer_modifiable: true,
    items: [{ reference_id: String(o.number), name: `Pedido #${o.number} - ${r.name}`.slice(0, 100), quantity: 1, unit_amount: Math.round(Number(o.total) * 100) }],
    payment_methods: [{ type: "PIX" }, { type: "CREDIT_CARD" }, { type: "DEBIT_CARD" }],
    soft_descriptor: r.name.replace(/[^A-Za-z0-9 ]/g, "").slice(0, 17) || "LigFood",
    redirect_url: `${SITE}/${r.slug}/pedido/${o.id}`,
    return_url: `${SITE}/${r.slug}/pedido/${o.id}`,
    notification_urls: [notify],
    payment_notification_urls: [notify],
  };
  if (phone.length >= 10) {
    body.customer = { name: String(o.customer_name).slice(0, 60), phone: { country: "+55", area: phone.slice(0, 2), number: phone.slice(2) } };
  }
  const res = await fetch(`${base(s.sandbox)}/checkouts`, {
    method: "POST",
    headers: { Authorization: `Bearer ${s.token}`, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error("pagbank checkout", res.status, JSON.stringify(out).slice(0, 800));
    // cliente sem dados válidos? tenta de novo sem o bloco customer
    if (body.customer && res.status === 400) {
      delete body.customer;
      const res2 = await fetch(`${base(s.sandbox)}/checkouts`, { method: "POST", headers: { Authorization: `Bearer ${s.token}`, "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(body) });
      const out2 = await res2.json().catch(() => ({}));
      if (res2.ok) return save(o.id, out2);
      console.error("pagbank checkout retry", res2.status, JSON.stringify(out2).slice(0, 800));
    }
    return json({ error: "Não foi possível gerar o pagamento" }, 502);
  }
  return save(o.id, out);
}

async function save(orderId: string, out: { id?: string; links?: { rel: string; href: string }[] }) {
  const link = out.links?.find((l) => l.rel === "PAY")?.href;
  if (!link) return json({ error: "PagBank não devolveu o link" }, 502);
  await db.from("orders").update({ payment_link: link, payment_ref: out.id ?? null }).eq("id", orderId);
  return json({ link });
}

async function notification(req: Request, url: URL) {
  if (url.searchParams.get("k") !== (await cfg("pagbank_webhook_key"))) return new Response("forbidden", { status: 403 });
  const restaurantId = url.searchParams.get("r") ?? "";
  const s = await settings(restaurantId);
  const b = await req.json().catch(() => ({}));
  const pagOrderId = typeof b?.id === "string" && b.id.startsWith("ORDE_") ? b.id : null;
  if (!s || !pagOrderId) return new Response("ok");
  // Confere no PagBank, com o token do restaurante, o que foi pago.
  const res = await fetch(`${base(s.sandbox)}/orders/${pagOrderId}`, { headers: { Authorization: `Bearer ${s.token}`, Accept: "application/json" } });
  if (!res.ok) { console.error("pagbank get order", res.status); return new Response("retry", { status: 500 }); }
  const po = await res.json();
  const ref = String(po.reference_id ?? "");
  const charges: { status?: string; amount?: { value?: number } }[] = po.charges ?? [];
  const paid = charges.find((c) => c.status === "PAID");
  const { data: o } = await db.from("orders").select("id, total, payment_status").eq("id", ref).eq("restaurant_id", restaurantId).maybeSingle();
  if (!o) return new Response("ok");
  if (paid && Number(paid.amount?.value) >= Math.round(Number(o.total) * 100)) {
    if (o.payment_status !== "paid") await db.from("orders").update({ payment_status: "paid", paid_at: new Date().toISOString() }).eq("id", o.id);
  } else if (charges.length && charges.every((c) => c.status === "DECLINED" || c.status === "CANCELED") && o.payment_status === "pending") {
    await db.from("orders").update({ payment_status: "failed" }).eq("id", o.id);
  }
  return new Response("ok");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return new Response("ok");
  const url = new URL(req.url);
  try {
    if (url.searchParams.has("k")) return await notification(req, url);
    const b = await req.json().catch(() => ({}));
    if (b.action === "checkout" && typeof b.order_id === "string" && /^[0-9a-f-]{36}$/.test(b.order_id)) return await checkout(b.order_id);
    return json({ error: "Requisição inválida" }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: "Erro interno" }, 500);
  }
});
