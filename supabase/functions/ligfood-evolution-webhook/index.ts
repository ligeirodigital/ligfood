// Recebe os eventos do WhatsApp (Evolution) das instâncias "ligfood-*", repassados pelo roteador do projeto "Pessoal".
// Grava as conversas e, se o atendente estiver ligado, responde com IA (Gemini) usando o cardápio do restaurante.
// Publicado sem JWT; exige ?k=<ligfood.config.webhook_key>.
// deno-lint-ignore-file no-explicit-any
import postgres from "npm:postgres@3.4.4";
import { cfg, sendText } from "../_shared/evo.ts";
import { AUDIO_REPLY, buildReply, detectIntents, fallbackReply, faqAnswers, isCloser } from "../_shared/botRules.ts";

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;
const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { max: 2, prepare: false });
const SITE = "https://ligfood.vercel.app";
const PAUSE_HOURS = 12;

function phoneFrom(key: any): string | null {
  const cands = [key?.remoteJid, key?.remoteJidAlt, key?.senderPn, key?.participant];
  const pn = cands.find((j) => typeof j === "string" && j.endsWith("@s.whatsapp.net"));
  return pn ? pn.split("@")[0].replace(/\D/g, "") : null; // grupos, status, canais e @lid sem número ficam de fora
}

function textOf(m: any): string {
  if (!m) return "";
  return m.conversation ?? m.extendedTextMessage?.text ?? m.imageMessage?.caption ?? m.videoMessage?.caption ??
    (m.audioMessage ? "[áudio]" : m.imageMessage ? "[imagem]" : m.stickerMessage ? "[figurinha]" : m.documentMessage ? "[documento]" :
      m.locationMessage ? "[localização]" : m.contactMessage ? "[contato]" : "");
}

const brl = (v: number) => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const DAYS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const PAY: Record<string, string> = { pix: "Pix", cartao: "cartão (na entrega)", dinheiro: "dinheiro" };
const STATUS: Record<string, string> = { new: "recebido, aguardando aceite", preparing: "em preparo", ready: "pronto", out_for_delivery: "saiu para entrega", delivered: "entregue", cancelled: "cancelado" };

async function buildContext(r: any, phone: string) {
  const [[open], cats, prods, zones, orders] = await Promise.all([
    sql`select ligfood.is_open(${r.id}) as v`,
    sql`select id, name from ligfood.categories where restaurant_id = ${r.id} and active order by position, name`,
    sql`select category_id, name, description, price, compare_at_price, available, option_groups from ligfood.products where restaurant_id = ${r.id} order by position, name`,
    sql`select name, fee from ligfood.delivery_zones where restaurant_id = ${r.id} and active order by fee, name`,
    sql`select number, status, total, created_at from ligfood.orders where restaurant_id = ${r.id}
         and (customer_phone = ${phone} or '55' || customer_phone = ${phone}) and created_at > now() - interval '2 days' order by created_at desc limit 3`,
  ]);
  const hours = r.hours && Object.keys(r.hours).length
    ? DAYS.map((d, i) => `${d}: ${(r.hours[String(i)] ?? []).map((s: any) => `${s.open}–${s.close}`).join(", ") || "fechado"}`).join("; ")
    : "sem horário fixo cadastrado";
  const menu = cats.map((c: any) => {
    const items = prods.filter((p: any) => p.category_id === c.id).map((p: any) => {
      const promo = p.compare_at_price && Number(p.compare_at_price) > Number(p.price) ? ` (de ${brl(p.compare_at_price)})` : "";
      const opts = (p.option_groups ?? []).map((g: any) => `${g.name}${g.min ? " [obrigatório]" : ""}: ${g.options.map((o: any) => o.name + (Number(o.price) ? ` +${brl(o.price)}` : "")).join(", ")}`).join(" | ");
      return `- ${p.name} — ${brl(p.price)}${promo}${p.available ? "" : " [ESGOTADO hoje]"}${p.description ? `. ${String(p.description).replace(/\s+/g, " ").slice(0, 160)}` : ""}${opts ? `\n    Opções: ${opts}` : ""}`;
    }).join("\n");
    return items ? `## ${c.name}\n${items}` : "";
  }).filter(Boolean).join("\n");
  const now = new Date().toLocaleString("pt-BR", { timeZone: "America/Fortaleza", weekday: "long", hour: "2-digit", minute: "2-digit" });

  return [
    `Você é o atendente virtual do restaurante "${r.name}" no WhatsApp.`,
    `Agora: ${now}. O restaurante está ${open.v ? "ABERTO" : "FECHADO"} agora.`,
    `Link do cardápio para fazer o pedido: ${SITE}/${r.slug}`,
    r.address ? `Endereço: ${r.address}` : "",
    `Horários: ${hours}.`,
    r.accepts_delivery ? `Entrega: sim. Taxas: ${zones.map((z: any) => `${z.name} ${Number(z.fee) ? brl(z.fee) : "grátis"}`).join("; ") || "consultar"}.` : "Entrega: não fazemos.",
    r.free_delivery_above ? `Frete grátis em pedidos a partir de ${brl(r.free_delivery_above)}.` : "",
    r.accepts_pickup ? "Retirada no local: sim." : "",
    Number(r.min_order) ? `Pedido mínimo: ${brl(r.min_order)}.` : "",
    r.avg_minutes ? `Tempo médio: ${r.avg_minutes} minutos.` : "",
    `Pagamento: ${(r.payment_methods ?? []).map((m: string) => PAY[m] ?? m).join(", ")}.`,
    "",
    "CARDÁPIO (use só isto; não invente itens, preços nem promoções):",
    menu || "(cardápio vazio)",
    "",
    orders.length ? `Pedidos recentes deste cliente: ${orders.map((o: any) => `#${o.number} (${STATUS[o.status] ?? o.status}, ${brl(o.total)})`).join("; ")}.` : "Este cliente não tem pedidos recentes.",
    r.bot_instructions ? `\nOrientações do restaurante:\n${r.bot_instructions}` : "",
    "",
    "REGRAS:",
    "- Responda em português do Brasil, de forma simpática, curta e direta (de 1 a 4 frases), no estilo WhatsApp. Pode usar *negrito* e poucos emojis.",
    "- Para fazer pedido, mande o link do cardápio: lá o cliente escolhe os itens, o endereço e o pagamento. Não anote pedidos pela conversa.",
    "- Se estiver fechado, diga o próximo horário de funcionamento e que o cliente pode ver o cardápio pelo link.",
    "- Nunca invente informação. Se não souber, se for reclamação, problema com pedido, cancelamento, ou se o cliente pedir para falar com uma pessoa, avise que vai chamar um atendente e termine a resposta com a marcação [ATENDENTE].",
    "- Sobre status de pedido, use só os pedidos recentes listados acima.",
  ].filter((l) => l !== "").join("\n");
}

async function aiReply(system: string, history: { role: string; content: string }[]) {
  const key = Deno.env.get("GEMINI_API_KEY") || (await cfg(sql, "gemini_api_key"));
  if (!key) return { error: "sem chave do Gemini" };
  const models = [(await cfg(sql, "gemini_model")) || "gemini-flash-latest", "gemini-2.5-flash"];
  for (const model of [...new Set(models)]) {
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, messages: [{ role: "system", content: system }, ...history], temperature: 0.4, max_tokens: 500 }),
    });
    const out = await res.json().catch(() => ({}));
    if (res.ok) return { text: String(out?.choices?.[0]?.message?.content ?? "").trim() };
    if (res.status !== 404 && res.status !== 400) return { error: `Gemini ${res.status}: ${JSON.stringify(out).slice(0, 300)}` };
  }
  return { error: "modelo do Gemini indisponível" };
}

async function handleInbound(r: any, phone: string, msgId: number) {
  // Espera alguns segundos: se o cliente mandar várias mensagens seguidas, responde uma vez só (à última).
  await new Promise((res) => setTimeout(res, 7000));
  const [latest] = await sql`select id from ligfood.wa_messages where restaurant_id = ${r.id} and phone = ${phone} and direction = 'in' order by id desc limit 1`;
  if (!latest || Number(latest.id) !== msgId) return;
  const [rest] = await sql`select * from ligfood.restaurants where id = ${r.id}`;
  if (!rest?.bot_enabled) return;
  const [ct] = await sql`select bot_paused_until from ligfood.wa_contacts where restaurant_id = ${r.id} and phone = ${phone}`;
  if (ct?.bot_paused_until && new Date(ct.bot_paused_until) > new Date()) return;

  const rows = await sql`select direction, author, body, created_at from ligfood.wa_messages where restaurant_id = ${r.id} and phone = ${phone}
    and body is not null and created_at > now() - interval '12 hours' order by id desc limit 16`;
  const recent = [...rows].reverse();
  // Mensagens do cliente desde a última resposta da loja (o cliente costuma mandar em partes).
  const lastOutIdx = recent.map((m: any) => m.direction).lastIndexOf("out");
  const burst = recent.slice(lastOutIdx + 1).filter((m: any) => m.direction === "in").map((m: any) => String(m.body)).join("\n");

  // 1) Respostas prontas (sem IA): saudação, cardápio, horário, entrega, tempo, retirada, pagamento, pedido.
  const [[open], zones, orders] = await Promise.all([
    sql`select ligfood.is_open(${r.id}) as v`,
    sql`select name, fee from ligfood.delivery_zones where restaurant_id = ${r.id} and active order by fee, name`,
    sql`select id, number, status from ligfood.orders where restaurant_id = ${r.id}
         and (customer_phone = ${phone} or '55' || customer_phone = ${phone}) and created_at > now() - interval '2 days' order by created_at desc limit 1`,
  ]);
  const link = `${SITE}/${rest.slug}`;
  const rule = buildReply(detectIntents(burst), rest, { open: !!open.v, link, zones, orders, trackBase: `${SITE}/${rest.slug}/pedido/` }, faqAnswers(burst, rest, link));
  if (rule) {
    await sendText(sql, rest, phone, rule.text, "bot");
    if (rule.handoff) await pause(r.id, phone);
    return;
  }

  // 2) Sem palavra conhecida: com chave da IA, a IA responde; sem chave, mensagem de boas-vindas com o link
  //    (no máximo uma vez a cada 30 min por cliente, para não ficar repetindo).
  if (/^\s*(\[áudio\]\s*)+$/.test(burst)) {
    await sendText(sql, rest, phone, `${AUDIO_REPLY}\n${link}`, "bot");
    return;
  }
  if (isCloser(burst)) return; // "ok", "obrigado", figurinha: não precisa responder
  const hasAi = !!(Deno.env.get("GEMINI_API_KEY") || (await cfg(sql, "gemini_api_key")));
  if (!hasAi) {
    const lastBot = recent.filter((m: any) => m.direction === "out" && m.author === "bot").pop();
    if (lastBot && Date.now() - new Date(lastBot.created_at).getTime() < 30 * 60_000) return;
    await sendText(sql, rest, phone, fallbackReply(rest, link), "bot");
    return;
  }
  const history = recent.map((m: any) => ({ role: m.direction === "in" ? "user" : "assistant", content: String(m.body) }));
  const ai = await aiReply(await buildContext(rest, phone), history);
  if (ai.error || !ai.text) {
    console.error("ia", ai.error);
    await sendText(sql, rest, phone, fallbackReply(rest, link), "bot");
    return;
  }
  let text = ai.text;
  const handoff = /\[ATENDENTE\]/i.test(text);
  text = text.replace(/\[ATENDENTE\]/gi, "").trim();
  if (text) await sendText(sql, rest, phone, text, "bot");
  if (handoff) await pause(r.id, phone);
}

async function pause(restaurantId: string, phone: string) {
  await sql`update ligfood.wa_contacts set bot_paused_until = now() + make_interval(hours => ${PAUSE_HOURS}) where restaurant_id = ${restaurantId} and phone = ${phone}`;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("ok");
  const key = await cfg(sql, "webhook_key");
  if (!key || new URL(req.url).searchParams.get("k") !== key) return new Response("forbidden", { status: 403 });
  let payload: any;
  try { payload = await req.json(); } catch { return new Response("bad json", { status: 400 }); }

  const instance = String(payload?.instance ?? "");
  const [r] = await sql`select id, slug, wa_instance from ligfood.restaurants where wa_instance = ${instance}`;
  if (!r) return new Response("unknown instance");

  const event = String(payload.event ?? "").toLowerCase().replace(/_/g, ".");
  const items: any[] = Array.isArray(payload.data) ? payload.data : payload.data ? [payload.data] : [];

  if (event === "connection.update") {
    const st = String(items[0]?.state ?? "");
    if (st) {
      const num = items[0]?.wuid ? String(items[0].wuid).split("@")[0] : null;
      await sql`update ligfood.restaurants set wa_status = ${st}, wa_status_at = now(), wa_number = coalesce(${num}, wa_number) where id = ${r.id}`;
    }
  } else if (event === "messages.upsert") {
    for (const d of items) {
      const phone = phoneFrom(d.key);
      const waId = d.key?.id;
      if (!phone || !waId) continue;
      if (d.message?.protocolMessage || d.message?.reactionMessage) continue;
      const body = textOf(d.message);
      const ts = Number(d.messageTimestamp) || Math.floor(Date.now() / 1000);

      if (d.key.fromMe) {
        // Eco de mensagem enviada pelo sistema? Casa com o registro feito antes do envio.
        const [mine] = await sql`update ligfood.wa_messages set wa_id = ${waId}
          where id = (select id from ligfood.wa_messages where restaurant_id = ${r.id} and phone = ${phone} and direction = 'out'
                       and (wa_id = ${waId} or (wa_id is null and body = ${body} and created_at > now() - interval '3 minutes'))
                       order by id desc limit 1)
          returning id`;
        if (mine) continue;
        // Mensagem digitada pelo restaurante no celular: registra e pausa o robô para este cliente.
        const ins = await sql`insert into ligfood.wa_messages (restaurant_id, phone, direction, author, body, wa_id, created_at)
          values (${r.id}, ${phone}, 'out', 'atendente', ${body}, ${waId}, to_timestamp(${ts})) on conflict (restaurant_id, wa_id) do nothing returning id`;
        if (ins.length) {
          await sql`insert into ligfood.wa_contacts (restaurant_id, phone, last_message_at, bot_paused_until)
            values (${r.id}, ${phone}, now(), now() + make_interval(hours => ${PAUSE_HOURS}))
            on conflict (restaurant_id, phone) do update set last_message_at = now(), bot_paused_until = excluded.bot_paused_until, unread = 0`;
        }
        continue;
      }

      const ins = await sql`insert into ligfood.wa_messages (restaurant_id, phone, direction, author, body, wa_id, created_at)
        values (${r.id}, ${phone}, 'in', 'cliente', ${body}, ${waId}, to_timestamp(${ts})) on conflict (restaurant_id, wa_id) do nothing returning id`;
      if (!ins.length) continue;
      await sql`insert into ligfood.wa_contacts (restaurant_id, phone, name, last_message_at, unread)
        values (${r.id}, ${phone}, ${d.pushName ?? null}, now(), 1)
        on conflict (restaurant_id, phone) do update set name = coalesce(excluded.name, ligfood.wa_contacts.name), last_message_at = now(), unread = ligfood.wa_contacts.unread + 1`;
      // Só mensagens novas (não sincronização de histórico) acionam o atendente.
      if (Date.now() / 1000 - ts < 600) {
        const job = handleInbound(r, phone, Number(ins[0].id)).catch((e) => console.error("bot", e));
        if (typeof EdgeRuntime !== "undefined") EdgeRuntime.waitUntil(job); else await job;
      }
    }
  }
  return new Response("ok");
});
