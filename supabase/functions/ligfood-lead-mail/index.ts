// Avisa por e-mail (Resend) cada lead da landing page do LigFood. Chamado pelo navegador depois de salvar o lead.
// Só envia para o e-mail fixo da Ligeiro Digital; sem RESEND_API_KEY nos Secrets, não faz nada.
import { sendMail } from "../_shared/mail.ts";

const TO = ["ligeirodigital@gmail.com"];
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, apikey, authorization, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const esc = (s: unknown) => String(s ?? "").slice(0, 300).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const INTENT: Record<string, string> = { demo: "Pediu demonstração", teste: "Começou o teste grátis", calculadora: "Usou a calculadora de comissão", whatsapp: "Clicou no WhatsApp" };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return new Response("ok", { headers: cors });
  const b = await req.json().catch(() => ({}));
  const phone = String(b.whatsapp ?? "").replace(/\D/g, "");
  if (String(b.name ?? "").trim().length < 2 || phone.length < 10 || phone.length > 13) return new Response("bad", { status: 400, headers: cors });
  const wa = `https://wa.me/${phone.startsWith("55") ? phone : "55" + phone}`;
  const calc = b.calc && typeof b.calc === "object" ? `<p>Calculadora: ${esc(JSON.stringify(b.calc))}</p>` : "";
  const r = await sendMail(TO, `🔔 Novo lead LigFood: ${String(b.name).trim().slice(0, 60)}`,
    `<h2>${esc(INTENT[b.intent] ?? b.intent)}</h2>
     <p><b>${esc(b.name)}</b><br>WhatsApp: <a href="${wa}">${esc(b.whatsapp)}</a></p>
     <p>Página: ${esc(b.page)}<br>Origem: ${esc(b.utm_source || "direto")}${b.utm_campaign ? ` · ${esc(b.utm_campaign)}` : ""}</p>${calc}
     <p><a href="${wa}">Chamar no WhatsApp</a></p>`);
  return new Response(JSON.stringify({ ok: r.ok, skipped: r.skipped ?? false }), { headers: { ...cors, "Content-Type": "application/json" } });
});
