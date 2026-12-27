// Conexão do WhatsApp de cada restaurante (QR Code, código, status, desconectar). Chamado pelo painel (usuário logado).
// deno-lint-ignore-file no-explicit-any
import postgres from "npm:postgres@3.4.4";
import { createClient } from "npm:@supabase/supabase-js@2";
import { errMsg, evo } from "../_shared/evo.ts";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { max: 1, prepare: false });
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function setStatus(id: string, state: string, number?: string | null) {
  await sql`update ligfood.restaurants set wa_status = ${state}, wa_status_at = now(),
    wa_number = coalesce(${number ?? null}, wa_number) where id = ${id}`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método não permitido" }, 405);

  const user = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    db: { schema: "ligfood" },
  });
  const { data: u } = await user.auth.getUser();
  if (!u?.user) return json({ error: "Faça login novamente" }, 401);

  let body: { restaurant_id?: string; action?: string; number?: string } = {};
  try { body = await req.json(); } catch { /* vazio */ }
  if (!body.restaurant_id) return json({ error: "Restaurante não informado" }, 400);
  const { data: can } = await user.rpc("can_manage", { p_restaurant: body.restaurant_id });
  if (!can) return json({ error: "Sem permissão para este restaurante" }, 403);

  const [r] = await sql`select id, slug, wa_instance, wa_status from ligfood.restaurants where id = ${body.restaurant_id}`;
  if (!r) return json({ error: "Restaurante não encontrado" }, 404);
  const inst = r.wa_instance || `ligfood-${r.slug}`.slice(0, 68);

  async function ensureInstance(number?: string) {
    const f = await evo(sql, "GET", `/instance/fetchInstances?instanceName=${inst}`);
    const exists = f.ok && Array.isArray(f.out) && f.out.length > 0;
    if (!exists) {
      const c = await evo(sql, "POST", "/instance/create", {
        instanceName: inst, integration: "WHATSAPP-BAILEYS", qrcode: true, ...(number ? { number } : {}),
      });
      if (!c.ok) throw new Error(errMsg(c.out, `Erro ${c.status} ao criar`));
      if (!r.wa_instance) await sql`update ligfood.restaurants set wa_instance = ${inst} where id = ${r.id}`;
      return c.out;
    }
    if (!r.wa_instance) await sql`update ligfood.restaurants set wa_instance = ${inst} where id = ${r.id}`;
    return null;
  }

  try {
    switch (body.action ?? "status") {
      case "status": {
        if (!r.wa_instance) return json({ state: "disconnected" });
        const f = await evo(sql, "GET", `/instance/fetchInstances?instanceName=${inst}`);
        const info = f.ok && Array.isArray(f.out) ? f.out[0] : null;
        if (!info) { await setStatus(r.id, "disconnected"); return json({ state: "disconnected" }); }
        const live = await evo(sql, "GET", `/instance/connectionState/${inst}`);
        const state = (live.ok ? live.out?.instance?.state : null) ?? info.connectionStatus ?? "unknown";
        const number = info.ownerJid ? String(info.ownerJid).split("@")[0] : info.number ?? null;
        await setStatus(r.id, state === "open" ? "open" : state, number);
        return json({ state, number, profileName: info.profileName ?? null });
      }
      case "qr": {
        const created = await ensureInstance();
        if (created?.qrcode?.base64) return json({ qr: created.qrcode.base64 });
        const c = await evo(sql, "GET", `/instance/connect/${inst}`);
        if (!c.ok) return json({ error: errMsg(c.out, `Erro ${c.status}`) }, 502);
        if (c.out?.instance?.state === "open") { await setStatus(r.id, "open"); return json({ connected: true }); }
        await setStatus(r.id, "connecting");
        return json({ qr: typeof c.out?.base64 === "string" ? c.out.base64 : null, waiting: !c.out?.base64 });
      }
      case "code": {
        const number = String(body.number ?? "").replace(/\D/g, "");
        if (number.length < 12) return json({ error: "Informe o número com 55 + DDD (ex.: 5521999998888)" }, 400);
        const created = await ensureInstance(number);
        if (created?.qrcode?.pairingCode) return json({ code: created.qrcode.pairingCode });
        const c = await evo(sql, "GET", `/instance/connect/${inst}?number=${number}`);
        if (!c.ok) return json({ error: errMsg(c.out, `Erro ${c.status}`) }, 502);
        await setStatus(r.id, "connecting");
        return json({ code: c.out?.pairingCode ?? null });
      }
      case "restart": {
        const c = await evo(sql, "POST", `/instance/restart/${inst}`, {});
        if (!c.ok) return json({ error: errMsg(c.out, `Erro ${c.status}`) }, 502);
        return json({ ok: true });
      }
      case "logout": {
        await evo(sql, "DELETE", `/instance/logout/${inst}`);
        await evo(sql, "DELETE", `/instance/delete/${inst}`);
        await sql`update ligfood.restaurants set wa_status = 'disconnected', wa_status_at = now(), wa_number = null where id = ${r.id}`;
        return json({ ok: true });
      }
      default:
        return json({ error: "Ação desconhecida" }, 400);
    }
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 502);
  }
});
