// Confere a cada 5 min (pg_cron) se o WhatsApp de cada restaurante está conectado.
// Caiu: marca no painel, tenta reiniciar a conexão e, depois de 10 min fora, manda e-mail de alerta.
// Publicado sem JWT; exige ?k=<ligfood.config.notify_key>.
// deno-lint-ignore-file no-explicit-any
import postgres from "npm:postgres@3.4.4";
import { cfg, evo } from "../_shared/evo.ts";
import { sendMail } from "../_shared/mail.ts";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { max: 1, prepare: false });

Deno.serve(async (req) => {
  const key = await cfg(sql, "notify_key");
  if (!key || new URL(req.url).searchParams.get("k") !== key) return new Response("forbidden", { status: 403 });
  const rows = await sql`select id, name, wa_instance, wa_status, wa_down_since, wa_alerted_at from ligfood.restaurants where wa_instance is not null and active`;
  const out: any[] = [];
  for (const r of rows) {
    const st = await evo(sql, "GET", `/instance/connectionState/${r.wa_instance}`);
    const state = st.ok ? String(st.out?.instance?.state ?? "unknown") : st.status === 404 ? "disconnected" : "unreachable";
    if (state === "open") {
      await sql`update ligfood.restaurants set wa_status = 'open', wa_down_since = null, wa_alerted_at = null, wa_checked_at = now(),
        wa_status_at = case when wa_status <> 'open' then now() else wa_status_at end where id = ${r.id}`;
      out.push({ r: r.name, state });
      continue;
    }
    const [u] = await sql`update ligfood.restaurants set wa_status = ${state === "unreachable" ? r.wa_status : state}, wa_checked_at = now(),
      wa_down_since = coalesce(wa_down_since, now()) where id = ${r.id} returning wa_down_since`;
    const downMin = (Date.now() - new Date(u.wa_down_since).getTime()) / 60000;
    if (state === "close" && downMin >= 4 && !r.wa_alerted_at) await evo(sql, "POST", `/instance/restart/${r.wa_instance}`, {});
    if (downMin >= 10 && !r.wa_alerted_at) {
      // Sem domínio verificado no Resend (RESEND_FROM vazio), só dá para enviar ao dono da conta Resend: avisa os admins.
      const ownersToo = !!Deno.env.get("RESEND_FROM");
      const to = (await sql`select distinct u.email from auth.users u
          where u.id in (select user_id from ligfood.admins)
             or (${ownersToo} and u.id in (select user_id from ligfood.members where restaurant_id = ${r.id} and role = 'owner'))`).map((x: any) => String(x.email));
      const sent = await sendMail(to, `⚠️ WhatsApp do ${r.name} desconectado`,
        `<p>O WhatsApp do <b>${r.name}</b> está desconectado há ${Math.round(downMin)} minutos.</p>
         <p>Enquanto isso, o atendente automático e os avisos de pedido não funcionam. Os pedidos pelo cardápio continuam entrando no painel.</p>
         <p>Para reconectar: <a href="https://ligfood.vercel.app/painel">abra o painel</a> → aba WhatsApp → Conectar com QR Code.</p>`);
      await sql`update ligfood.restaurants set wa_alerted_at = now() where id = ${r.id}`;
      out.push({ r: r.name, state, alert: sent.ok ? "enviado" : sent.skipped ? "sem chave do Resend" : `erro ${sent.status}` });
      continue;
    }
    out.push({ r: r.name, state, downMin: Math.round(downMin) });
  }
  return new Response(JSON.stringify(out), { headers: { "Content-Type": "application/json" } });
});
